import { isTrue } from '../compare.js'
import * as ns from '../namespaces.js'
import { parseInteger } from '../numeric.js'
import { compileNodeEx, copyArg } from './compile.js'
import { compileListArgs, evaluateListArgs } from './listArgs.js'

function hasType (ptr, type) {
  return ptr.out([ns.rdf.type]).terms.some(term => type.equals(term))
}

function lazyCompile (funcContext, ptr) {
  let func = null

  return context => {
    if (!func) {
      func = funcContext.functionRegistry.compile(ptr)
    }

    return func(context)
  }
}

function compileArg (funcContext) {
  return funcContext.compile([{
    ...copyArg,
    property: ns.shnex.arg
  }], async (context, arg) => {
    const { args, focusNode } = context
    const term = arg.term
    const index = parseInteger(term)

    if (index !== null) {
      const value = args.get(Number(index))

      return focusNode.node(value ? [value] : [])
    }

    if (term && term.termType === 'NamedNode') {
      const argFunc = args.get(term.value)

      if (typeof argFunc === 'function') {
        return argFunc(context.create({ args: new Map(), variables: new Map() }))
      }
    }

    return focusNode.node([])
  })
}

function compileListParameterFunction (funcContext, property) {
  const argFuncs = compileListArgs(funcContext, property.term)
  const bodyFunc = lazyCompile(funcContext, property.out([ns.sh.bodyExpression]))

  return async context => {
    const terms = await evaluateListArgs(argFuncs, context)

    if (!terms) {
      return context.focusNode.node([])
    }

    const args = new Map(terms.map((term, index) => [index, term]))
    const result = (await bodyFunc(context.create({ args, variables: new Map() }))).terms

    if (result.length > 1) {
      throw new Error(`body of list parameter function ${property.value} produced more than one node`)
    }

    return context.focusNode.node(result)
  }
}

function compileNamedParameterFunction (funcContext, funcPtr) {
  const paths = funcPtr.out([ns.sh.parameter]).out([ns.sh.path])
  const argFuncs = new Map()

  for (const path of paths) {
    const argPtr = funcContext.expression.out([path.term])

    if (argPtr.length !== 0) {
      argFuncs.set(path.value, compileNodeEx(funcContext, argPtr))
    }
  }

  const bodyFunc = lazyCompile(funcContext, funcPtr.out([ns.sh.bodyExpression]))

  return async context => {
    const result = await bodyFunc(context.create({ args: argFuncs, variables: new Map() }))

    return context.focusNode.node(result.terms)
  }
}

function findNamedParameterFunction (property) {
  for (const parameter of property.in([ns.sh.path])) {
    if (!isTrue(parameter.out([ns.sh.keyParameter]).term)) {
      continue
    }

    for (const func of parameter.in([ns.sh.parameter])) {
      if (hasType(func, ns.sh.NamedParameterExpressionFunction) && func.out([ns.sh.bodyExpression]).term) {
        return func
      }
    }
  }

  return null
}

function compileCustomFunction (funcContext, property) {
  if (hasType(property, ns.sh.ListParameterExpressionFunction) && property.out([ns.sh.bodyExpression]).term) {
    return compileListParameterFunction(funcContext, property)
  }

  const namedFunc = findNamedParameterFunction(property)

  if (namedFunc) {
    return compileNamedParameterFunction(funcContext, namedFunc)
  }

  return null
}

export {
  compileArg,
  compileCustomFunction
}
