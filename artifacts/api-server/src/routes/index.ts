import { Router } from "express";
import healthRouter from "./health";
import shopRouter from "./shop";
import accountRouter from "./account";

const router = Router();

router.use(healthRouter);
router.use("/shop", shopRouter);
router.use("/account", accountRouter);

export default router;
