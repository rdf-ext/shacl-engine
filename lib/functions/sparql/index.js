import TermMap from '@rdfjs/term-map'
import * as ns from '../../namespaces.js'
import { compileListArgs, evaluateListArg, evaluateListArgs } from '../../node-expr/listArgs.js'
import { special, standard } from './functions.js'

function checkArity (property, argFuncs, min, max) {
  if (argFuncs.length < min || argFuncs.length > max) {
    throw new Error(`${property.value} called with ${argFuncs.length} arguments`)
  }
}

function compileStandard (property, [min, max, func]) {
  return funcContext => {
    const argFuncs = compileListArgs(funcContext, property)

    checkArity(property, argFuncs, min, max)

    return async context => {
      const terms = await evaluateListArgs(argFuncs, context)

      if (!terms) {
        return context.focusNode.node([])
      }

      return context.focusNode.node([await func(context, ...terms)])
    }
  }
}

function compileSpecial (property, [min, max, func]) {
  return funcContext => {
    const argFuncs = compileListArgs(funcContext, property)

    checkArity(property, argFuncs, min, max)

    return async context => {
      const args = argFuncs.map(argFunc => () => evaluateListArg(argFunc, context))

      return context.focusNode.node([await func(context, ...args)])
    }
  }
}

const funcs = new TermMap([
  ...Object.entries(standard).map(([name, def]) => [ns.sparql[name], compileStandard(ns.sparql[name], def)]),
  ...Object.entries(special).map(([name, def]) => [ns.sparql[name], compileSpecial(ns.sparql[name], def)])
])

export default funcs
