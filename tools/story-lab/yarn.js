// The package barrel eagerly imports React. Only bundle the headless interpreter.
import {YarnRunner} from '../../node_modules/yarn-spinner-runner-ts/dist/runtime/runner.js';
import program from './compiled-yarn.json' with {type:'json'};
import {tagged} from './lines.js';

export function createYarn(data=program) {
  const runner=new YarnRunner(data,{startAt:'Start'});
  return {next(index) {
    if (index!==undefined) runner.advance(index);
    const line=runner.currentResult;
    runner.advance();
    const result=runner.currentResult;
    return tagged(line,result?.type==='options'?result.options:[]);
  }};
}
