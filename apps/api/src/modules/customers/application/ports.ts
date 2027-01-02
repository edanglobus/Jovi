// What the customers use cases need from the outside. Adapters implement these.
import type {
  CustomerCard,
  CustomerFilterChoices,
  CustomerFilters,
  CustomerListItem,
  CustomerLookup,
  CustomerOrder,
  EditCustomer,
  ErasedCustomer,
  PhoneE164,
  SaveCustomerFilters,
  SavedCustomerFilter,
} from "@jovi/shared";

export type EraseAnswer =
  | { outcome: "erased"; customer: ErasedCustomer }
  | { outcome: "has_open_job" | "not_found" };

/** The fields to change; one left out stays, null clears it. */
export type CustomerChanges = Omit<EditCustomer, "businessId">;

export type EditAnswer =
  | { outcome: "edited"; customer: CustomerCard }
  | { outcome: "phone_taken" | "not_found" };

/** What the customers list asks the database; null means "no filter". */
export interface CustomerSearchRequest {
  businessId: string | null;
  term: string | null;
  /** Digits of the term, only when it has PHONE_SEARCH_MIN_DIGITS or more. */
  digits: string | null;
  after: { at: string; id: string } | null;
  rows: number;
  /** "saved": the last saved first. */
  sort: CustomerOrder | "saved";
  filters: CustomerFilters | null;
}

export interface CustomerSearchRows {
  /** `at` is where the row stands in the order, the database's own text, kept for the cursor. */
  items: { at: string; item: CustomerListItem }[];
  total: number;
}

export interface CustomersRepo {
  /** The business's customer with this E.164 phone, or null. Runs as the caller. */
  findByPhone(userId: string, businessId: string, phone: PhoneE164): Promise<CustomerLookup | null>;
  /**
   * Erases phone, name and last address, and the jobs' address, notes and custom fields, saved
   * answers too (customers.erase). Runs as the caller.
   */
  erase(userId: string, businessId: string, customerId: string): Promise<EraseAnswer>;
  /** The customers list (customers.search). Runs as the caller. */
  search(userId: string, request: CustomerSearchRequest): Promise<CustomerSearchRows>;
  /** One live customer of the business, or null (customers.by_id). Runs as the caller. */
  byId(userId: string, businessId: string, customerId: string): Promise<CustomerCard | null>;
  /** Changes a live customer of the business (customers.edit). Runs as the caller. */
  edit(
    userId: string,
    businessId: string,
    customerId: string,
    changes: CustomerChanges,
  ): Promise<EditAnswer>;
}

export type SaveFiltersAnswer =
  | { outcome: "ok"; savedFilter: SavedCustomerFilter }
  | { outcome: "not_found" | "too_many" };

/** What the Filters of the list offer, and the mixes a person keeps (B1002). All run as the caller. */
export interface CustomerFiltersRepo {
  /** customers.filter_choices; null: every business where the caller sees customers. */
  choices(userId: string, businessId: string | null): Promise<CustomerFilterChoices>;
  /** The caller's own, last changed first; null when they don't see customers there. */
  listSaved(userId: string, businessId: string): Promise<SavedCustomerFilter[] | null>;
  /** The caller's same name is replaced; a new one past 20 is refused. */
  save(userId: string, body: SaveCustomerFilters): Promise<SaveFiltersAnswer>;
}
