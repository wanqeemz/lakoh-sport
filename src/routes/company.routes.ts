// ROUTE AWAM - MAKLUMAT SYARIKAT (/api/company): nama, alamat dan hubungan untuk laman web.
import { Router } from "express";

import { getCompanySettings } from "../services/invoice";

/**
 * Public store details for the About Us page. Only the contact fields are
 * shared; the registration number and invoice note stay in the office.
 */
export const companyRouter = Router();

companyRouter.get("/", async (_req, res) => {
  try {
    const { name, address, phone, email, website } = await getCompanySettings();
    return res.json({ success: true, data: { name, address, phone, email, website } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load the store details" });
  }
});
