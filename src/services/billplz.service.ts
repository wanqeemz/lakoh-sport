
const BILLPLZ_BASE_URL =
  process.env.BILLPLZ_BASE_URL ||
  "https://www.billplz-sandbox.com/api/v3";

type CreateBillInput = {
  collectionId: string;
  email: string;
  name: string;
  amount: number; // In sen: RM50.00 = 5000
  description: string;
  callbackUrl: string;
  redirectUrl: string;
};

type BillplzBillResponse = {
  id: string;
  url: string;
  state: string;
  amount: number;
  paid: boolean;
};

export async function createBill(input: CreateBillInput) {
  const apiKey = process.env.BILLPLZ_API_KEY;

  if (!apiKey) {
    throw new Error("BILLPLZ_API_KEY is not configured");
  }

  const formData = new URLSearchParams({
    collection_id: input.collectionId,
    email: input.email,
    name: input.name,
    amount: String(input.amount),
    description: input.description,
    callback_url: input.callbackUrl,
    redirect_url: input.redirectUrl,
  });

  const response = await fetch(`${BILLPLZ_BASE_URL}/bills`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formData,
  });

//   const result = await response.json();
const responseText = await response.text();

let result: BillplzBillResponse;

try {
  result = JSON.parse(responseText) as BillplzBillResponse;
} catch {
  throw new Error(
    `Billplz returned non-JSON response. ` +
      `HTTP ${response.status}, ` +
      `Content-Type: ${response.headers.get("content-type")}, ` +
      `Response: ${responseText.slice(0, 300)}`
  );
}

  if (!response.ok) {
    throw new Error(
      `Billplz request failed (${response.status}): ${JSON.stringify(result)}`
    );
  }

  return result as BillplzBillResponse;
}
