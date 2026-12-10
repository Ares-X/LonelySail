import { QS } from '../voyage/catalog.js';
import { StoryRunner } from './runner.js';

// Diagnostic builds only (tools/qa-bundle.cjs imports this): `?test&story=<knot>&facts=a,b`
// opens that passage once the voyage starts, as a captain who knows just those facts.
const knot=QS.get('story');
if (knot) StoryRunner.previewPassage(knot,(QS.get('facts') || '').split(',').filter(Boolean));
