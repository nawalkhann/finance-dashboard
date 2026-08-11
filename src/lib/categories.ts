// Plaid's personal_finance_category includes TRANSFER_IN / TRANSFER_OUT
// for money moving between a person's own accounts (e.g. a CD deposit,
// a savings transfer) — that's not real spending or income, so every
// "spending" or "income" aggregation in the app excludes these two,
// rather than letting internal transfers inflate the numbers.
export const TRANSFER_CATEGORIES = ["TRANSFER_IN", "TRANSFER_OUT"];
