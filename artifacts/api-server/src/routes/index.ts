import { Router, type IRouter } from "express";
import healthRouter from "./health";
import portfolioRouter from "./portfolio";
import tradesRouter from "./trades";
import positionsRouter from "./positions";
import insightsRouter from "./insights";
import exchangeRouter from "./exchange";
import settingsRouter from "./settings";
import riskRouter from "./risk";
import backtestRouter from "./backtest";
import diagnosticsRouter from "./diagnostics";
import tbaRouter from "./tba";

const router: IRouter = Router();

router.use(healthRouter);
router.use(portfolioRouter);
router.use(tradesRouter);
router.use(positionsRouter);
router.use(insightsRouter);
router.use(exchangeRouter);
router.use(settingsRouter);
router.use(riskRouter);
router.use(backtestRouter);
router.use(diagnosticsRouter);
router.use(tbaRouter);

export default router;
