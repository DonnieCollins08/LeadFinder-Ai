-- Speeds up the per-state phone-duplicate check during large (statewide) imports.
create index if not exists businesses_state_phone_idx on businesses (state, phone) where phone is not null;
