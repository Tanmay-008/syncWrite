import { Router } from "express";
import { isAuthenticatedUser } from "../middleware/auth.middleware";
import { askAgent, streamAgent } from "../controllers/agent.controller";

const router = Router();

router.post("/ask/:id", isAuthenticatedUser, askAgent);
router.get("/stream/:id", isAuthenticatedUser, streamAgent);

export default router;
