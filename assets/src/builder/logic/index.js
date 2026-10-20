/**
 * Public entry point for the logic engine — importing this module
 * registers every built-in operator/action/data-source (module-load side
 * effect, same pattern fields/builtins.js already uses) and re-exports
 * the engine API. Every consumer (the builder UI, the front-end renderer,
 * a future automations feature) imports from here, not from individual
 * files under logic/, so the registration side effect always runs first.
 */
import './operators/builtins.js';
import './actions/builtins.js';
import './dataSources/builtins.js';

export { registerOperator, getOperator, getAllOperators, getOperatorsForKind } from './operators/registry.js';
export { registerActionType, getActionType, getAllActionTypes } from './actions/registry.js';
export { registerDataSource, getDataSource, getAllDataSources } from './dataSources/registry.js';
export { baseFieldState } from './actions/builtins.js';
export { createContext, get, getFromSource, parseRefId } from './engine/context.js';
export { buildEvaluationOrder } from './engine/graph.js';
export { collectReadFieldRefs } from './engine/readRefs.js';
export { evaluateLogicNode, evaluateRuleTrigger, evaluateRules, traceLogicNode, explainTrace } from './engine/evaluate.js';
export { on, off, emit } from './engine/events.js';
export { genRuleId } from './ids.js';
export { CURRENT_SCHEMA_VERSION, emptyCondition, emptyGroup, emptyRule } from './schema.js';
