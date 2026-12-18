CREATE OR REPLACE FUNCTION public.track_receipt_retry_started_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.processing_status = 'retry_required' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.receipt_retry_started_at = pg_catalog.now();
    ELSIF OLD.processing_status IS DISTINCT FROM NEW.processing_status
       OR NEW.receipt_retry_started_at IS NULL THEN
      NEW.receipt_retry_started_at = pg_catalog.now();
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
