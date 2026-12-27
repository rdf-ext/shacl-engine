# shacl-engine

[![build status](https://img.shields.io/github/actions/workflow/status/rdf-ext/shacl-engine/test.yaml?branch=master)](https://github.com/rdf-ext/shacl-engine/actions/workflows/test.yaml)
[![npm version](https://img.shields.io/npm/v/shacl-engine.svg)](https://www.npmjs.com/package/shacl-engine)

A fast [SHACL](https://www.w3.org/TR/shacl/) engine for data provided as [RDF/JS](http://rdf.js.org/data-model-spec/) objects.

The package can be tested on the [SHACL Playground](https://playground.rdf-ext.org/shacl/), which runs client-side in the browser.
Additionally, with [rdf-ext-cli](https://github.com/rdf-ext/rdf-ext-cli), there is a command-line tool for validating RDF data from files, URLs, or even SPARQL endpoints.

**️🔥️🔥 Experimental Branch 🔥️️🔥**

This is a branch for experimental features.
See the features sections for more details.

## Features

Here is an overview of the [SHACL 1.2 specifications](https://github.com/w3c/data-shapes) and what this library implements.
The specifications are still W3C Working Drafts, so they can change.

- [X] [SHACL 1.2 Core](https://www.w3.org/TR/shacl12-core/), not yet supported:
  - `sh:condition`
  - `sh:closed` at property shapes
  - `sh:nodeKind sh:TripleTerm`
  - `sh:uniqueLang` for directional language strings
  - a list of classes as value of `sh:rootClass`
  - `sh:subsetOf` at node shapes
  - some edge cases of `sh:closed` and `sh:uniqueValuesFor`
- [X] [SHACL 1.2 SPARQL Extensions](https://www.w3.org/TR/shacl12-sparql/): SPARQL-based constraints, targets with
  `sh:targetNode`, and node expressions, not yet supported:
  - SPARQL-based constraint components
  - SPARQL functions
  - `sh:severity` and `sh:deactivated` at SPARQL-based constraints
  - some rules for prefix declarations, messages, and failures
- [X] [SHACL 1.2 Node Expressions](https://www.w3.org/TR/shacl12-node-expr/), not yet supported:
  - the functions `sparql:md5`, `sparql:sha1`, `sparql:sha256`, `sparql:sha384`, and `sparql:sha512`
- [ ] [SHACL 1.2 Inference Rules](https://www.w3.org/TR/shacl12-inference-rules/)

A list of supported Node Expression Functions can be found in the `lib/functions.js` JavaScript file.

Additional features include:

- Debug output in the validation report, showing passed validations and traversing steps.
- Coverage support, providing a subgraph of all triples covered by the shape.

### Performance

The package offers significant performance improvements, being 15-26x faster than other JavaScript or Python packages.
It demonstrates a 15x speed boost in a benchmark that validates [shacl-shacl](https://www.w3.org/TR/shacl/#shacl-shacl) shapes against themselves, with even greater gains (26x faster) in larger, [real-world examples](https://github.com/rdf-ext/shacl-engine/issues/12#issuecomment-1940875628).
For more details about the benchmark, see [this blog post](https://www.bergnet.org/2023/03/2023/shacl-engine/).

## Install

```bash
npm install --save shacl-engine
```

## Usage

### Engine

The `Engine` class can be imported from the main package:

```javascript
import { Engine } from 'shacl-engine'
```

Or from the class file:

```javascript
import Engine from 'shacl-engine/Engine.js'
```

The constructor must be called with the shapes as an RDF/JS [DatasetCore](https://rdf.js.org/dataset-spec/#datasetcore-interface) object.
The second argument is an object for various options:

- `conformanceDisallows`: An iterable object of severity [Terms](http://rdf.js.org/data-model-spec/#term-interface). (*optional*)
  A report doesn't conform if it contains a result with one of these severities.
  The default is `sh:Info`, `sh:Warning`, and `sh:Violation`.
- `constraints`: Additional constraint components, for example, the SPARQL constraints. (*optional*)
- `coverage`: Boolean flag to enable collecting covered quads. (*optional*)
  If coverage is enabled, `debug`, `details`, and `trace` are also enabled.
- `debug`: Generate debug results for successful validations. (*optional*)
- `details`: Generate nested result details. (*optional*)
- `factory`: A RDF/JS [DataFactory](http://rdf.js.org/data-model-spec/#datafactory-interface), which is used to generate the report (*required*).
  To read the report as RDF with `report.dataset`, `report.ptr`, or `report.term`, it also needs the `dataset()` method of a [DatasetCoreFactory](https://rdf.js.org/dataset-spec/#datasetcorefactory-interface), which, for example, [rdf-ext](https://github.com/rdf-ext/rdf-ext) provides.
- `functions`: Additional node expression functions, for example, the SPARQL node expressions. (*optional*)
- `subClassOfInShapesGraph`: Boolean flag to look up `rdfs:subClassOf` triples in the shapes graph in addition to the data graph. (*optional*)
  By default, only the data graph is used, as defined in SHACL 1.2.
- `trace`: Generate results for path traversing. (*optional*)
- `variables`: A `Map` of variable names to [grapoi](https://github.com/rdf-ext/grapoi) pointers, used by `shnex:var`. (*optional*)

The validations can be executed with the `.validate(data, shapes)` method.
The data must have the following structure:

- `dataset`: An RDF/JS [DatasetCore](https://rdf.js.org/dataset-spec/#datasetcore-interface) object that contains the quads. (*required*)
- `terms`: An iterable object of RDF/JS [Terms](http://rdf.js.org/data-model-spec/#term-interface) that will be used as initial focus nodes. (*optional*)

The shapes object is optional, but if given must have the following structure:

- `terms`: An iterable object of RDF/JS [Terms](http://rdf.js.org/data-model-spec/#term-interface) that refers to the initial set of shapes. (*optional*)
  This doesn't limit the nested shapes.

#### Example

The following example reads the shapes and data from the list coverage test, creates an `Engine` instance, and runs the validation:

```javascript
import rdfDataModel from '@rdfjs/data-model'
import rdfDataset from '@rdfjs/dataset'
import toNT from '@rdfjs/to-ntriples'
import fromFile from 'rdf-utils-fs/fromFile.js'
import Engine from 'shacl-engine/Engine.js'

async function main () {
  // read the shape and data from the list coverage test
  const filename = new URL('../test/assets/coverage/list.ttl', import.meta.url)
  const dataset = rdfDataset.dataset()

  for await (const quad of fromFile(filename.pathname)) {
    dataset.add(quad)
  }

  // create an engine instance for the shapes in the given dataset
  const engine = new Engine(dataset, { factory: rdfDataModel })

  // run the validation process
  const report = await engine.validate({ dataset })

  // check if the data conforms to the given shape
  console.log(`conforms: ${report.conforms}`)
}

main()
```

See the `examples` folders for more examples.

### Node Expressions

The `.eval(data, expression)` method evaluates a single node expression.
Both arguments are [grapoi](https://github.com/rdf-ext/grapoi) pointers: `data` points to the focus node in the data graph and
`expression` points to the node expression in the shapes graph.
The result is a pointer to the terms returned by the expression.

```javascript
const result = await engine.eval(data, expression)

console.log(result.values)
```

### SPARQL Support

The `Engine` comes with the core SHACL validations out-of-the-box.
SPARQL-based constraints and node expressions must be added for SPARQL support.
They can be imported from `shacl-engine/sparql.js` as shown below:

```javascript
import rdfDataModel from '@rdfjs/data-model'
import Engine from 'shacl-engine/Engine.js'
import { constraints, functions } from 'shacl-engine/sparql.js'

const engine = new Engine(dataset, {
  constraints,
  factory: rdfDataModel,
  functions
})
```

## Changes from version 1 to 2

### API

| Version 1 | Version 2 |
|---|---|
| `Validator` class in `shacl-engine/Validator.js` | `Engine` class in `shacl-engine/Engine.js` |
| `factory.shacl.validator()` of the `shacl-engine/Factory.js` factory | `factory.shacl.engine()` |
| `validations` and `targetResolvers` exported by `shacl-engine/sparql.js` | `constraints` and `functions` |
| `validations` option | `constraints` option |
| `targetResolvers` option | removed |
| custom targets with `sh:target`, as defined in [SHACL Advanced Features](https://w3c.github.io/shacl/shacl-af/index.html#targets) | not supported anymore, `sh:target` is ignored; SPARQL-based targets can be written as `sh:targetNode [ sh:select "..." ]` |
| `rdfs:subClassOf` triples of the shapes graph are used for class targets | only used with the `subClassOfInShapesGraph` option |

New are the `.eval()` method and the `conformanceDisallows`, `functions` and `variables` options.

Custom constraint components have to be adapted:

- The compile function is called with `(shape, context)`. `shape.validator` doesn't exist anymore, `context.getShape()`
  returns the shape for a pointer.
- The compiled validation uses other keys: `node` for node shapes and `value` for each value of a property shape replace
  `generic`, and `values` for all values of a property shape replaces `property`.
- A shape is validated with `shape.validateNode(context)` instead of `shape.validate(context)`.

### Values

The literal values are now handled with the rules of [rdf-datatypes](https://github.com/rdf-ext/rdf-datatypes).
Some data and shapes give a different result than in version 1:

| Constraint | Version 1 | Version 2 |
|---|---|---|
| `sh:minCount`, `sh:maxCount`, `sh:minLength`, `sh:maxLength` | values like `" 1 "^^xsd:integer` or `"1"` are accepted | only values of an integer datatype which are valid and not negative are accepted, other values throw an error |
| `sh:minInclusive`, `sh:maxInclusive`, `sh:minExclusive`, `sh:maxExclusive` | literals with leading or trailing spaces, like `" 5 "^^xsd:integer`, can be compared | such literals are invalid, which is a violation |
| `sh:datatype` and value ranges | days which don't exist in the month, like `"2024-02-30"^^xsd:date`, are valid | such days are invalid |
| `sh:datatype` | `xsd:string` values with U+0000 and `xsd:Name` values like `"a b"` are valid | such values are invalid |
| `sh:languageIn` | the language tag has to start with the range, case-sensitive | the range is matched like with `langMatches` in SPARQL: `EN` and `*` match `en`, but `e` and the empty string don't match it, and `en` doesn't match `eng` |
