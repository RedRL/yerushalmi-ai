import {production} from '../journey/production';
import { Router } from 'express';
import { healthRouter } from './health.routes';
import { journey } from '../journey/router';
import { contactRouter } from './contact.routes';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(contactRouter);
apiRouter.use(production);
apiRouter.use(journey);
