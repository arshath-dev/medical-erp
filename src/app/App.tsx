import { RouterProvider } from "react-router";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { router } from "./routes";

export default function App() {
  return (
    // NotificationProvider sits inside AuthProvider because it subscribes as
    // the signed-in user, and outside the router so a single live listener
    // survives navigation instead of being torn down on every route change.
    <AuthProvider>
      <NotificationProvider>
        <RouterProvider router={router} />
      </NotificationProvider>
    </AuthProvider>
  );
}
