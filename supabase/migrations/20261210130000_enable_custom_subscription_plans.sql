ALTER TABLE public.plans DROP CONSTRAINT IF EXISTS plans_code_check;
ALTER TABLE public.plans ADD CONSTRAINT plans_code_check CHECK (code ~ '^[a-z][a-z0-9_-]{1,31}$');
CREATE OR REPLACE FUNCTION public.owner_create_plan(_code text,_name text,_price_egp numeric,_monthly_limit integer,_max_file_size_bytes bigint,_trial_days integer,_is_active boolean DEFAULT true)
RETURNS public.plans LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_plan public.plans;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner access required'; END IF;
 IF _code IS NULL OR _code !~ '^[a-z][a-z0-9_-]{1,31}$' OR _code IN ('free','pro','business') THEN RAISE EXCEPTION 'Use a unique plan code: lowercase letters, numbers, hyphens or underscores (2–32 characters)'; END IF;
 IF _name IS NULL OR length(trim(_name)) < 2 OR length(trim(_name)) > 60 THEN RAISE EXCEPTION 'Plan name must be 2–60 characters'; END IF;
 IF _price_egp < 0 OR _monthly_limit < 1 OR _max_file_size_bytes < 1 OR _trial_days < 0 THEN RAISE EXCEPTION 'Plan values are outside allowed ranges'; END IF;
 INSERT INTO public.plans(code,name,price_egp,monthly_analysis_limit,max_file_size_bytes,trial_days,is_active)
 VALUES(lower(_code),trim(_name),_price_egp,_monthly_limit,_max_file_size_bytes,_trial_days,coalesce(_is_active,true)) RETURNING * INTO v_plan;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
 VALUES(auth.uid(),'plan.created','plan',v_plan.code,jsonb_build_object('name',v_plan.name,'price_egp',v_plan.price_egp,'monthly_limit',v_plan.monthly_analysis_limit,'max_file_size_bytes',v_plan.max_file_size_bytes,'trial_days',v_plan.trial_days,'is_active',v_plan.is_active));
 RETURN v_plan;
END; $function$;
REVOKE ALL ON FUNCTION public.owner_create_plan(text,text,numeric,integer,bigint,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_create_plan(text,text,numeric,integer,bigint,integer,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_payment_request(_plan_code text,_amount_egp numeric,_transaction_reference text,_idempotency_key uuid,_receipt_path text DEFAULT NULL)
RETURNS public.payment_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_request public.payment_requests; v_plan public.plans; v_reference text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 v_reference:=trim(coalesce(_transaction_reference,''));
 IF length(v_reference)<4 OR length(v_reference)>120 THEN RAISE EXCEPTION 'Enter a valid transaction reference (4–120 characters)'; END IF;
 IF _idempotency_key IS NULL THEN RAISE EXCEPTION 'A valid request key is required'; END IF;
 SELECT * INTO v_plan FROM public.plans WHERE code=_plan_code AND is_active=true FOR SHARE;
 IF NOT FOUND OR _plan_code='free' THEN RAISE EXCEPTION 'Invalid subscription plan'; END IF;
 IF _amount_egp IS NULL OR _amount_egp<=0 OR _amount_egp<>round(_amount_egp,2) THEN RAISE EXCEPTION 'Enter a valid payment amount'; END IF;
 IF v_plan.price_egp>0 AND _amount_egp<>v_plan.price_egp THEN RAISE EXCEPTION 'Payment amount does not match the current plan price'; END IF;
 IF EXISTS(SELECT 1 FROM public.payment_requests WHERE lower(transaction_reference)=lower(v_reference) AND status IN ('pending','approved')) THEN RAISE EXCEPTION 'This transaction reference has already been submitted'; END IF;
 INSERT INTO public.payment_requests(user_id,plan_code,amount_egp,transaction_reference,idempotency_key,receipt_path)
 VALUES(auth.uid(),_plan_code,_amount_egp,v_reference,_idempotency_key,NULL)
 ON CONFLICT(user_id,idempotency_key) DO UPDATE SET idempotency_key=EXCLUDED.idempotency_key RETURNING * INTO v_request;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
 VALUES(auth.uid(),'payment.submitted','payment_request',v_request.id::text,jsonb_build_object('plan',_plan_code,'amount_egp',_amount_egp));
 RETURN v_request;
END; $function$;

CREATE OR REPLACE FUNCTION public.review_payment_request(_request_id uuid,_approve boolean,_reason text DEFAULT NULL)
RETURNS public.payment_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_request public.payment_requests; v_plan public.plans;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner access required'; END IF;
 SELECT * INTO v_request FROM public.payment_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payment request not found'; END IF;
 IF v_request.status<>'pending' THEN RAISE EXCEPTION 'Payment request has already been reviewed'; END IF;
 IF NOT _approve AND coalesce(length(trim(_reason)),0)<3 THEN RAISE EXCEPTION 'A rejection reason is required'; END IF;
 IF _approve THEN
  SELECT * INTO v_plan FROM public.plans WHERE code=v_request.plan_code AND is_active=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'The requested plan is no longer available'; END IF;
  IF v_plan.price_egp>0 AND v_request.amount_egp<>v_plan.price_egp THEN RAISE EXCEPTION 'Payment amount no longer matches the plan price'; END IF;
 END IF;
 UPDATE public.payment_requests SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,review_reason=CASE WHEN _approve THEN NULL ELSE trim(_reason) END,reviewed_by=auth.uid(),reviewed_at=now()
 WHERE id=_request_id RETURNING * INTO v_request;
 IF _approve THEN
  INSERT INTO public.subscriptions(user_id,plan_code,status,started_at,current_period_start,current_period_end,trial_ends_at)
  VALUES(v_request.user_id,v_request.plan_code,'active',now(),now(),now()+interval '1 month',NULL)
  ON CONFLICT(user_id) DO UPDATE SET plan_code=excluded.plan_code,status='active',started_at=now(),current_period_start=now(),current_period_end=now()+interval '1 month',trial_ends_at=NULL,updated_at=now();
 END IF;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
 VALUES(auth.uid(),CASE WHEN _approve THEN 'payment.approved' ELSE 'payment.rejected' END,'payment_request',v_request.id::text,jsonb_build_object('user_id',v_request.user_id,'plan',v_request.plan_code,'amount_egp',v_request.amount_egp,'reason',v_request.review_reason));
 RETURN v_request;
END; $function$;