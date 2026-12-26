import { useState, useEffect, useCallback } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import {
    COMPANY_SETTINGS_DOC,
    DEFAULT_COMPANY_PROFILE,
    SETTINGS_COLLECTION,
    withDefaults,
    type CompanyProfile,
} from "../config/companyProfile";

/**
 * The company profile is read on nearly every PDF export, but it changes
 * perhaps twice a year. Caching it in module scope means the second and
 * later reads in a session cost nothing, instead of one Firestore read per
 * generated document.
 */
let cachedProfile: CompanyProfile | null = null;
let inFlight: Promise<CompanyProfile> | null = null;
const listeners = new Set<(p: CompanyProfile) => void>();

export async function fetchCompanyProfile(force = false): Promise<CompanyProfile> {
    if (cachedProfile && !force) return cachedProfile;
    if (inFlight && !force) return inFlight;

    inFlight = (async () => {
        try {
            const snap = await getDoc(doc(db, SETTINGS_COLLECTION, COMPANY_SETTINGS_DOC));
            cachedProfile = withDefaults(snap.exists() ? (snap.data() as Partial<CompanyProfile>) : null);
        } catch {
            // Offline, or rules deny reads — fall back rather than break the PDF.
            cachedProfile = { ...DEFAULT_COMPANY_PROFILE };
        }
        listeners.forEach((fn) => fn(cachedProfile!));
        return cachedProfile;
    })();

    try {
        return await inFlight;
    } finally {
        inFlight = null;
    }
}

export async function saveCompanyProfile(profile: CompanyProfile): Promise<void> {
    await setDoc(doc(db, SETTINGS_COLLECTION, COMPANY_SETTINGS_DOC), profile, { merge: true });
    cachedProfile = withDefaults(profile);
    listeners.forEach((fn) => fn(cachedProfile!));
}

/** Synchronous accessor for code paths that cannot await (PDF builders). */
export function getCachedCompanyProfile(): CompanyProfile {
    return cachedProfile || DEFAULT_COMPANY_PROFILE;
}

export function useCompanyProfile() {
    const [profile, setProfile] = useState<CompanyProfile>(() => cachedProfile || DEFAULT_COMPANY_PROFILE);
    const [loading, setLoading] = useState(!cachedProfile);

    useEffect(() => {
        let alive = true;
        listeners.add(setProfile);
        fetchCompanyProfile()
            .then((p) => { if (alive) setProfile(p); })
            .finally(() => { if (alive) setLoading(false); });
        return () => {
            alive = false;
            listeners.delete(setProfile);
        };
    }, []);

    const save = useCallback(async (next: CompanyProfile) => {
        await saveCompanyProfile(next);
    }, []);

    return { profile, loading, save, refetch: () => fetchCompanyProfile(true) };
}
