import { Router } from "express";
import { importController } from "../controllers/import.controller";

const router = Router();

// ---------------- VESSEL / VOYAGE ----------------
router.get("/vessels", (req, res) =>
  importController.getVessels(req, res)
);

router.get("/voyages", (req, res) =>
  importController.getVoyages(req, res)
);

// ---------------- BAY ----------------
router.get("/bays", (req, res) =>
  importController.getBayList(req, res)
);

router.get("/bay-layout", (req, res) =>
  importController.getBayLayout(req, res)
);

// ---------------- VSP (NEW) ----------------

// 🔹 Level 1 → Shipping Line Summary
router.get("/vsp", (req, res) =>
  importController.getVspSummary(req, res)
);

// 🔹 Level 2 → Container Details per Shipping Line
router.get("/vsp-details", (req, res) =>
  importController.getVspDetailsByParty(req, res)
);

export default router;