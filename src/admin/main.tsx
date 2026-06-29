import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import AdminApp from "./AdminApp";
import "../index.css";
import "../i18n";

// Admin is dark-themed like the main app.
document.documentElement.classList.add("dark");
document.documentElement.classList.remove("light");

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <AdminApp />
  </HelmetProvider>,
);
