import { Router, type IRouter } from "express";
import healthRouter from "./health";
import screenroom from "./screenroom";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/screenroom", screenroom);

export default router;
