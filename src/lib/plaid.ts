import { Configuration, PlaidApi, PlaidEnvironments } from "plaid";

// PLAID_ENV should be "sandbox" while developing — sandbox lets you use
// Plaid's fake test bank ("Platypus Bank") with username "user_good"
// and password "pass_good" to simulate a real Plaid Link flow without
// touching a real bank account.

const plaidConfig = new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV || "sandbox"],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
      "PLAID-SECRET": process.env.PLAID_SECRET,
    },
  },
});

export const plaidClient = new PlaidApi(plaidConfig);
