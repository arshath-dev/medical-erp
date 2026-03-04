import { Link } from "react-router";
import { AppButton } from "../components/shared/AppButton";
import { Home } from "lucide-react";

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <h1 className="text-text-primary mb-2">404</h1>
      <p className="text-text-muted mb-6">Page not found</p>
      <Link to="/">
        <AppButton><Home className="w-4 h-4" /> Back to Dashboard</AppButton>
      </Link>
    </div>
  );
}
