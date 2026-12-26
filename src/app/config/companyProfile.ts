/**
 * The company's own identity, as printed on invoices and ledger statements.
 *
 * This used to be hardcoded in three separate places (InvoicePDF.ts,
 * TallyPDF.ts and the sidebar), so changing the letterhead meant editing
 * code. It now lives in Firestore at settings/company and is editable from
 * the Settings page; DEFAULT_COMPANY_PROFILE below is the fallback, kept
 * byte-identical to what the PDFs printed before, so nothing changes
 * visually until someone deliberately saves new values.
 */

export interface CompanyProfile {
    name: string;
    /** Second line under the name, e.g. a tagline or unit name. */
    tagline: string;
    addressLine1: string;
    addressLine2: string;
    city: string;
    pincode: string;
    state: string;
    email: string;
    phone: string;
    gstNo: string;
    /** Drug licence numbers — statutory on medical-distribution letterheads. */
    drugLicence1: string;
    drugLicence2: string;
    /** Bank block printed on the invoice. */
    bankName: string;
    bankAccountNo: string;
    bankIfsc: string;
    bankBranch: string;
    /** Prefix of the voucher series, e.g. "SMD" -> SMD/746/26-27. */
    voucherPrefix: string;
}

export const COMPANY_SETTINGS_DOC = "company";
export const SETTINGS_COLLECTION = "settings";

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
    name: "SKANDA-INFIX",
    tagline: "BESTQUALITY",
    addressLine1: "9/11, DEVAR COLONY, WORAIYUR",
    addressLine2: "",
    city: "TRICHY",
    pincode: "620003",
    state: "Tamilnadu",
    email: "skandasurgicals22@gmail.com",
    phone: "9344664199",
    gstNo: "33ESCPD8665J1ZI",
    drugLicence1: "",
    drugLicence2: "",
    bankName: "IOB ( CHINTHAMANIBRANCH)TRICHY",
    bankAccountNo: "137502000002294",
    bankIfsc: "IOBA0001375",
    bankBranch: "CHINTHAMANI",
    voucherPrefix: "SKI",
};

/**
 * Merges a stored profile over the defaults.
 *
 * Only *missing* keys fall back. A key the user has deliberately cleared
 * stays cleared — otherwise blanking the tagline or a drug-licence number
 * would silently reprint the built-in value on the next invoice.
 */
export function withDefaults(stored: Partial<CompanyProfile> | null | undefined): CompanyProfile {
    if (!stored) return { ...DEFAULT_COMPANY_PROFILE };
    const merged = { ...DEFAULT_COMPANY_PROFILE };
    (Object.keys(DEFAULT_COMPANY_PROFILE) as (keyof CompanyProfile)[]).forEach((key) => {
        const v = stored[key];
        if (typeof v === "string") merged[key] = v;
    });
    return merged;
}

/** The address block as printed, one array entry per line. */
export function addressLines(p: CompanyProfile): string[] {
    const lines: string[] = [];
    if (p.addressLine1) lines.push(p.addressLine1);
    if (p.addressLine2) lines.push(p.addressLine2);
    const cityLine = [p.city, p.pincode].filter(Boolean).join(" - ");
    if (cityLine) lines.push(cityLine);
    if (p.drugLicence1) lines.push(`DL No: ${p.drugLicence1}`);
    if (p.drugLicence2) lines.push(`DL No: ${p.drugLicence2}`);
    if (p.phone) lines.push(`Contact: ${p.phone}`);
    if (p.email) lines.push(`E-Mail : ${p.email}`);
    return lines;
}
