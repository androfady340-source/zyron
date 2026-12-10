CREATE OR REPLACE FUNCTION public.submit_payment_request(
  _plan_code text,
  _amount_egp numeric,
  _transaction_reference text,
  _idempotency_key uuid,
  _receipt_path text DEFAULT NULL
)
RETURNS public.payment_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_request public.payment_requests;
  v_plan public.plans;
  v_reference text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  v_reference := trim(coalesce(_transaction_reference, ''));
  IF length(v_reference) < 4 OR length(v_reference) > 120 THEN
    RAISE EXCEPTION 'Enter a valid transaction reference (4–120 characters)';
  END IF;
  IF _idempotency_key IS NULL THEN
    RAISE EXCEPTION 'A valid request key is required';
  END IF;
  SELECT * INTO v_plan FROM public.plans
  WHERE code = _plan_code AND is_active = true FOR SHARE;
  IF NOT FOUND OR _plan_code = 'free' THEN
    RAISE EXCEPTION 'Invalid subscription plan';
  END IF;
  IF _amount_egp IS NULL OR _amount_egp <= 0 OR _amount_egp <> round(_amount_egp, 2) THEN
    RAISE EXCEPTION 'Enter a valid payment amount';
  END IF;
  IF _plan_code <> 'business' AND _amount_egp <> v_plan.price_egp THEN
    RAISE EXCEPTION 'Payment amount does not match the current plan price';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.payment_requests
    WHERE lower(transaction_reference) = lower(v_reference)
      AND status IN ('pending', 'approved')
  ) THEN
    RAISE EXCEPTION 'This transaction reference has already been submitted';
  END IF;
  INSERT INTO public.payment_requests(
    user_id, plan_code, amount_egp, transaction_reference, idempotency_key, receipt_path
  )
  VALUES (auth.uid(), _plan_code, _amount_egp, v_reference, _idempotency_key, NULL)
  ON CONFLICT (user_id, idempotency_key)
  DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
  RETURNING * INTO v_request;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), 'payment.submitted', 'payment_request', v_request.id::text,
    jsonb_build_object('plan', _plan_code, 'amount_egp', _amount_egp)
  );
  RETURN v_request;
END;
$function$;
