import {parseYarn} from '../../node_modules/yarn-spinner-runner-ts/dist/parse/parser.js';
import {compile} from '../../node_modules/yarn-spinner-runner-ts/dist/compile/compiler.js';

export const compileYarn=source=>compile(parseYarn(source));
