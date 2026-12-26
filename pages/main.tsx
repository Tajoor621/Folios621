import { createRoot } from "react-dom/client";
import { FolioApp } from "../src/components/folio/folio-app";
import "../src/styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Folio root is missing");
createRoot(root).render(<FolioApp />);
