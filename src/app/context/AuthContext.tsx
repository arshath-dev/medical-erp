import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../config/firebase";
import { notify } from "../services/notifications";
import { AUDIENCE_ADMINS } from "../domain/notification";

export type UserRole = "admin" | "employee";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  registerAdmin: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  isAuthenticated: boolean;
}

/** Exported so a harness or test can supply a value without Firebase Auth. */
export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  // Set while register() is writing the new user's Firestore doc, so the
  // onAuthStateChanged listener (which fires as soon as the account is
  // created, before that doc write lands) doesn't race-sign them out.
  const registeringRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        try {
          let userDoc = await getDoc(doc(db, "users", firebaseUser.uid));

          if (!userDoc.exists() && registeringRef.current) {
            // register() is mid-flight and will call setUser() itself once
            // its Firestore write completes — don't sign out from under it.
            setLoading(false);
            return;
          }

          if (!userDoc.exists() && firebaseUser.email === "admin@skandha.com") {
            // Auto-recover if seed script UID didn't match real Auth UID
            await setDoc(doc(db, "users", firebaseUser.uid), {
              name: "System Admin",
              email: firebaseUser.email,
              role: "admin",
              phone: "+91 00000 00000",
              isActive: true,
              createdAt: new Date().toISOString().split("T")[0],
            });
            userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
          }

          if (userDoc.exists()) {
            const data = userDoc.data();
            setUser({
              id: firebaseUser.uid,
              name: data.name,
              email: firebaseUser.email!,
              role: data.role as UserRole,
            });
          } else {
            // User exists in Auth but not Firestore — sign them out
            await signOut(auth);
            setUser(null);
            setAuthError("No account found. Use the seed script or contact admin.");
          }
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // user state updated by onAuthStateChanged
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
        setAuthError("Invalid email or password.");
      } else if (code === "auth/too-many-requests") {
        setAuthError("Too many attempts. Please try again later.");
      } else if (code === "auth/operation-not-allowed") {
        setAuthError("Email/Password sign-in is not enabled for this project. Contact an admin.");
      } else if (code === "auth/network-request-failed") {
        setAuthError("Network error. Check your connection and try again.");
      } else {
        setAuthError("Login failed. Please try again.");
      }
      throw err;
    }
  };

  const register = async (name: string, email: string, password: string) => {
    setAuthError(null);
    registeringRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = {
        name,
        email,
        role: "employee" as UserRole,
        phone: "",
        isActive: true,
        createdAt: new Date().toISOString().split("T")[0],
      };
      await setDoc(doc(db, "users", cred.user.uid), newUser);
      setUser({ id: cred.user.uid, name: newUser.name, email: newUser.email, role: newUser.role });

      notify({
        type: "user.registered",
        title: `New employee account · ${name}`,
        body: `${email} registered through the public sign-up page.`,
        audience: AUDIENCE_ADMINS,
        link: "/employees",
        actorId: cred.user.uid,
        actorName: name,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-in-use") {
        setAuthError("An account with this email already exists.");
      } else if (code === "auth/weak-password") {
        setAuthError("Password should be at least 6 characters.");
      } else if (code === "auth/invalid-email") {
        setAuthError("Enter a valid email address.");
      } else if (code === "auth/operation-not-allowed") {
        setAuthError("Email/Password sign-in is not enabled for this project. Contact an admin.");
      } else if (code === "auth/network-request-failed") {
        setAuthError("Network error. Check your connection and try again.");
      } else {
        setAuthError("Registration failed. Please try again.");
      }
      throw err;
    } finally {
      registeringRef.current = false;
    }
  };

  // Self-registration as admin — any number of admin accounts may be created
  // this way (no single-admin restriction; matches firestore.rules).
  const registerAdmin = async (name: string, email: string, password: string) => {
    setAuthError(null);
    registeringRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = {
        name,
        email,
        role: "admin" as UserRole,
        phone: "",
        isActive: true,
        createdAt: new Date().toISOString().split("T")[0],
      };
      await setDoc(doc(db, "users", cred.user.uid), newUser);
      setUser({ id: cred.user.uid, name: newUser.name, email: newUser.email, role: newUser.role });

      // Anyone who can reach /admin-register can grant themselves admin, so
      // this is raised as critical: existing admins should see a new peer
      // appear immediately rather than discover it later.
      notify({
        type: "user.registered",
        severity: "critical",
        title: `New ADMIN account · ${name}`,
        body: `${email} self-registered with full admin access. Remove it if this was not expected.`,
        audience: AUDIENCE_ADMINS,
        link: "/employees",
        actorId: cred.user.uid,
        actorName: name,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-in-use") {
        setAuthError("An account with this email already exists.");
      } else if (code === "auth/weak-password") {
        setAuthError("Password should be at least 6 characters.");
      } else if (code === "auth/invalid-email") {
        setAuthError("Enter a valid email address.");
      } else if (code === "auth/operation-not-allowed") {
        setAuthError("Email/Password sign-in is not enabled for this project. Contact an admin.");
      } else if (code === "auth/network-request-failed") {
        setAuthError("Network error. Check your connection and try again.");
      } else {
        setAuthError("Registration failed. Please try again.");
      }
      throw err;
    } finally {
      registeringRef.current = false;
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, authError, login, register, registerAdmin, logout, resetPassword, isAuthenticated: !!user }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
