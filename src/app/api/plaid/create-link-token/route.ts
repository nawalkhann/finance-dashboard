import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { CountryCode, Products } from "plaid";
import { plaidClient } from "@/lib/plaid";

// This runs first: it asks Plaid for a short-lived "link token" that
// the frontend's Plaid Link widget uses to open the connect-a-bank flow.
// The link token is NOT the same as an access token — it can't be used
// to read any financial data, so it's safe to send to the browser.
export async function POST() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: userId },
      client_name: "Finance Dashboard",
      products: [Products.Transactions],
      country_codes: [CountryCode.Us],
      language: "en",
    });

    return NextResponse.json({ linkToken: response.data.link_token });
  } catch (error) {
    console.error("Error creating link token:", error);
    return NextResponse.json({ error: "Failed to create link token" }, { status: 500 });
  }
}
