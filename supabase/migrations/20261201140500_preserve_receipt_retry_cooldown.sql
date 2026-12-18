ALTER TABLE public.expense_items
  ADD COLUMN IF NOT EXISTS receipt_retry_started_at timestamptz;

UPDATE public.expense_items
SET receipt_retry_started_at = updated_at
WHERE processing_status = 'retry_required'
  AND receipt_retry_started_at IS NULL;

CREATE OR REPLACE FUNCTION public.track_receipt_retry_started_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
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

DROP TRIGGER IF EXISTS expense_items_track_receipt_retry_started_at
  ON public.expense_items;

CREATE TRIGGER expense_items_track_receipt_retry_started_at
BEFORE INSERT OR UPDATE OF processing_status
ON public.expense_items
FOR EACH ROW
EXECUTE FUNCTION public.track_receipt_retry_started_at();
