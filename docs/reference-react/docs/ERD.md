# Database ERD

```mermaid
erDiagram
    direction LR

    public_expense_item_transfer_pairs {
        string created_at
        string created_by
        string group_id FK
        string is_root
        string offset_item_id FK
        string source_item_id FK
        string target_item_id FK
        string transfer_id FK
    }
    public_expense_items {
        string amount_cents
        string comment
        string created_at
        string created_by
        string id PK
        string is_payer_allocation
        string is_receipt
        string item_date
        string list_id FK
        string name
        string paid_by_member_id FK
        string parent_item_id FK
        string processing_status
        string receipt_retry_started_at
        string receipt_storage_path
        string updated_at
    }
    public_expense_list_member_names {
        string display_name
        string list_id FK
        string member_id FK
    }
    public_expense_list_payments {
        string amount_cents
        string from_member_id FK
        string id PK
        string list_id FK
        string paid_at
        string paid_by_user_id FK
        string status
        string to_member_id FK
    }
    public_expense_lists {
        string auto_close
        string completed_at
        string completed_by
        string completed_by_user_id FK
        string created_at
        string created_by
        string created_by_user_id FK
        string day_of_month
        string group_id FK
        string id PK
        string interval
        string list_type
        string name
        string paid_at
        string paid_by
        string paid_by_user_id FK
        string status
    }
    public_group_lists {
        string completed_at
        string completed_by
        string created_at
        string created_by
        string group_id FK
        string id PK
        string is_paid
        string name
        string paid_at
        string paid_by
        string status
    }
    public_group_members {
        string can_close_lists
        string can_create_items
        string can_delete_items
        string can_edit_items
        string can_edit_splits
        string contact_id FK
        string created_at
        string display_name
        string email
        string group_id FK
        string id PK
        string invite_expires_at
        string invite_token_hash
        string membership_status
        string role
        string sort_nr
        string user_id FK
    }
    public_group_split_defaults {
        string group_id FK
        string split_rule
        string updated_at
    }
    public_groups {
        string archived_at
        string created_at
        string created_by
        string id PK
        string name
        string updated_at
    }
    public_item_split {
        string item_id FK
        string split_rule
        string updated_at
    }
    public_personal_contacts {
        string created_at
        string display_name
        string email
        string id PK
        string owner_user_id FK
    }
    public_expense_item_transfer_pairs ||--o{ public_groups : group_id
    public_expense_item_transfer_pairs ||--o{ public_expense_items : offset_item_id
    public_expense_item_transfer_pairs ||--o{ public_expense_items : source_item_id
    public_expense_item_transfer_pairs ||--o{ public_expense_items : target_item_id
    public_expense_items ||--o{ public_expense_lists : list_id
    public_expense_items }|..o{ public_group_members : paid_by_member_id
    public_expense_items }|..o{ public_expense_items : parent_item_id
    public_expense_list_member_names ||--o{ public_expense_lists : list_id
    public_expense_list_member_names ||--o{ public_group_members : member_id
    public_expense_list_payments ||--o{ public_group_members : from_member_id
    public_expense_list_payments ||--o{ public_expense_lists : list_id
    public_expense_list_payments ||--o{ public_group_members : to_member_id
    public_expense_lists ||--o{ public_groups : group_id
    public_group_lists ||--o{ public_groups : group_id
    public_group_members }|..o{ public_personal_contacts : contact_id
    public_group_members ||--o{ public_groups : group_id
    public_group_split_defaults ||--o{ public_groups : group_id
    public_item_split ||--o{ public_expense_items : item_id
```

## Legend

- **PK**: Primary Key
- **FK**: Foreign Key
- **||--o{**: Required One to Many relationship
- **}|..o{**: Optional relationship

## Schemas

### public
- Tables: expense_item_transfer_pairs, expense_items, expense_list_member_names, expense_list_payments, expense_lists, group_lists, group_members, group_split_defaults, groups, item_split, personal_contacts


*Generated on 2026-12-04T09:14:35.543Z*