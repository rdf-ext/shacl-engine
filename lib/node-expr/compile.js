import parsePath from '../parsePath.js'

function compileCopy (functionContext, arg) {
  return () => {
    return arg
  }
}

function compileArg (functionContext, argPtr, { asArray, compile, raw }) {
  if (asArray && argPtr.length !== 0) {
    const ptrs = argPtr.isList() ? [...argPtr.list()] : [argPtr]
    const itemsFuncs = ptrs.map(ptr => compile(functionContext, ptr))

    return shapeContext => Promise.all(itemsFuncs.map(itemFunc => itemFunc(shapeContext)))
  }

  if (raw || !argPtr.isList()) {
    return compile(functionContext, argPtr)
  }

  return compile(functionContext, argPtr.node([...argPtr.list()].map(ptr => ptr.term)))
}

function compileFunc (functionContext, args, func) {
  const argsFuncs = args.map(arg => {
    if (!arg.compile) {
      throw new Error('Missing compile argument')
    }

    if (!arg.property) {
      throw new Error('Missing property argument')
    }

    const argPtr = functionContext.expression.out([arg.property])

    if (arg.default && argPtr.length === 0) {
      return arg.default
    }

    const argFunc = compileArg(functionContext, argPtr, arg)

    if (arg.lazy) {
      return shapeContext => {
        return async (overrides = {}) => {
          if (Object.keys(overrides).length === 0) {
            return argFunc(shapeContext)
          }

          return argFunc(shapeContext.create(overrides))
        }
      }
    }

    return argFunc
  })

  return async shapeContext => {
    const args = await Promise.all(argsFuncs.map(argFunc => argFunc(shapeContext)))

    return func(shapeContext, ...args)
  }
}

function compileNodeEx (functionContext, expression) {
  let ptrs

  if (expression.isList()) {
    ptrs = [...expression.list()]
  } else {
    ptrs = [...expression]
  }

  const argFuncs = ptrs.map(ptr => functionContext.functionRegistry.compile(ptr))

  if (argFuncs.length === 1) {
    const [argFunc] = argFuncs

    return async shapeContext => shapeContext.focusNode.node((await argFunc(shapeContext)).terms)
  }

  return async shapeContext => {
    const results = await Promise.all(argFuncs.map(argFunc => argFunc(shapeContext)))

    return shapeContext.focusNode.node(results.flatMap(result => result.terms))
  }
}

function compilePath (functionContext, path) {
  const steps = parsePath(path)

  return () => steps
}

const copyArg = {
  compile: compileCopy,
  raw: true
}

const nodeExpArg = {
  compile: compileNodeEx
}

const nodeExpFuncArg = {
  compile: compileNodeEx,
  lazy: true
}

const pathArg = {
  compile: compilePath,
  raw: true
}

export {
  compileFunc,
  compileNodeEx,
  copyArg,
  nodeExpArg,
  nodeExpFuncArg,
  pathArg
}
