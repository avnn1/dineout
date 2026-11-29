import { Router } from "express";
import { updateProfileSchema } from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { publicUser } from "./auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    res.json({ user: publicUser(req.currentUser!) });
  } catch (err) {
    next(err);
  }
});

router.patch("/", async (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.currentUser!.id },
      data: { displayName: input.displayName },
    });
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

export { router as profileRouter };
