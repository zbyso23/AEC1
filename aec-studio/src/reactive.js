// Persistent DOM bindings: no subtree replacement, no virtual DOM allocation.
function signal(initial){let value=initial;const subs=new Set();return {get:()=>value,set(v){if(Object.is(v,value))return;value=v;for(const f of [...subs])f(v)},subscribe(f){subs.add(f);f(value);return()=>subs.delete(f)}}}
function bind(node,prop,s){return s.subscribe(v=>{if(node[prop]!==v)node[prop]=v})}
