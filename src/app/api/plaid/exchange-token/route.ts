import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { CountryCode } from "plaid";
import { plaidClient } from "@/lib/plaid";
import { prisma } from "@/lib/prisma";
import { encryptToken } from "@/lib/encryption";

// After the user finishes the Plaid Link flow in the browser, Plaid
// hands us back a short-lived "public token." We exchange it here for
// a long-lived "access token" — the thing we actually store and use to
// pull transactions going forward. This exchange has to happen
// server-side; the access token should never reach the browser.
export async function POST(request: Request) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { publicToken } = await request.json();

  if (!publicToken) {
    return NextResponse.json({ error: "Missing publicToken" }, { status: 400 });
  }

  try {
    // 1. Exchange public token -> access token + item ID
    const exchangeResponse = await plaidClient.itemPublicTokenExchange({
      public_token: publicToken,
    });
    const accessToken = exchangeResponse.data.access_token;
    const itemId = exchangeResponse.data.item_id;

    // 2. Find or create our local User row for this Clerk user.
    //    (In a full app you'd do this once at signup via a Clerk
    //    webhook — doing it lazily here is fine for Phase 1.)
    const user = await prisma.user.upsert({
      where: { clerkId },
      update: {},
      create: { clerkId, email: `${clerkId}@placeholder.local` },
    });

    // 3. Fetch account details for this item so we know balances,
    //    account names, and institution info to store.
    const accountsResponse = await plaidClient.accountsGet({
      access_token: accessToken,
    });

    // 4. The item only gives us an institution_id (e.g. "ins_136441") —
    //    look up the real, human-readable bank name to store instead.
    //    If this call fails for any reason, fall back to the raw ID
    //    rather than blocking the whole account link.
    const institutionId = accountsResponse.data.item.institution_id;
    let institutionName = institutionId ?? "Unknown institution";

    if (institutionId) {
      try {
        const institutionResponse = await plaidClient.institutionsGetById({
          institution_id: institutionId,
          country_codes: [CountryCode.Us],
        });
        institutionName = institutionResponse.data.institution.name;
      } catch (lookupError) {
        console.error("Institution lookup failed, using raw ID:", lookupError);
      }
    }

    const createdAccounts = await Promise.all(
      accountsResponse.data.accounts.map((account) =>
        prisma.account.create({
          data: {
            userId: user.id,
            // Encrypted at rest — the plaintext accessToken above is
            // only ever held in memory for this request, to call Plaid;
            // what actually lands in the database is ciphertext.
            plaidAccessToken: encryptToken(accessToken),
            plaidItemId: itemId,
            plaidAccountId: account.account_id,
            institutionName,
            accountName: account.name,
            accountType: account.type,
            accountSubtype: account.subtype ?? null,
            currentBalance: account.balances.current ?? 0,
            availableBalance: account.balances.available ?? null,
            isoCurrencyCode: account.balances.iso_currency_code ?? "USD",
          },
        })
      )
    );

    return NextResponse.json({ accounts: createdAccounts });
  } catch (error) {
    console.error("Error exchanging token:", error);
    return NextResponse.json({ error: "Failed to link account" }, { status: 500 });
  }
}
