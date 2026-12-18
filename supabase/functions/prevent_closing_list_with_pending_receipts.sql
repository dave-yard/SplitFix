CREATE OR REPLACE FUNCTION public.prevent_closing_list_with_pending_receipts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF OLD.status::text = 'open'
     AND NEW.status::text <> 'open'
     AND EXISTS (
       SELECT 1
       FROM public.expense_items AS ei
       WHERE ei.list_id = NEW.id
         AND ei.is_receipt IS TRUE
         AND ei.parent_item_id IS NULL
         AND ei.processing_status IN (
           'pending_upload', 'uploaded', 'processing', 'retry_required', 'needs_review'
         )
     ) THEN
    RAISE EXCEPTION 'This list has receipt items that still need processing or review.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;
