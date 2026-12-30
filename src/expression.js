const cache=new Map(),priority={or:1,and:2,'=':3,'!=':3,'<':3,'>':3,'<=':3,'>=':3,'+':4,'-':4,'*':5,'/':5,'%':5};
function compile(source){const tokens=[];let pos=0;while(pos<source.length){if(/\s/.test(source[pos])){pos++;continue}const format=/^%-?\d*(?:\.\d+)?s\b/.exec(source.slice(pos));if(format){tokens.push({type:'literal',value:format[0]});pos+=format[0].length;continue;}const m=/^(?:('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|([#$][\w|.:]+)|(\d+(?:\.\d+)?)|(and\b|or\b|not\b|true\b|false\b)|(!=|<=|>=|[()=<>+*/%-])|([A-Za-z_]\w*))/.exec(source.slice(pos));if(m?.[6]&&/^\s*\(/.test(source.slice(pos+m[0].length)))throw Error('不支持函数调用 '+m[6]);if(!m)throw Error('无法识别表达式，位置 '+(pos+1));// Vanilla files also compare with unquoted words, such as ($size = small).
 tokens.push(m[6]?{type:'literal',value:m[6]}:m[1]?{type:'literal',value:m[1].slice(1,-1).replace(/\\(['"\\])/g,'$1')}:m[2]?{type:'ref',value:m[2]}:m[3]?{type:'literal',value:Number(m[3])}:m[4]&&['true','false'].includes(m[4])?{type:'literal',value:m[4]==='true'}:{type:'op',value:m[4]||m[5]});pos+=m[0].length;if(tokens.length>2000)throw Error('表达式过长')}let i=0;function expr(min=0){let t=tokens[i++],left;if(!t)throw Error('表达式不完整');if(t.type==='literal'||t.type==='ref')left=t;else if(t.value==='('){left=expr();if(tokens[i]?.type==='op'&&tokens[i].value===')')i++;else if(i<tokens.length)throw Error('缺少右括号')}else if(t.value==='not'||t.value==='-')left={type:'unary',op:t.value,value:expr(6)};else throw Error('无效运算符 '+t.value);while(tokens[i]&&priority[tokens[i].value]>=min){const op=tokens[i++].value;left={type:'binary',op,left,right:expr(priority[op]+1)}}return left}const tree=expr();
 // Game files themselves end with a bracket too many or too few, and still work.
 while(tokens[i]?.type==='op'&&tokens[i].value===')'&&tokens.slice(i).every(token=>token.value===')'))i++;
 if(i!==tokens.length)throw Error('表达式末尾存在未解析内容');return tree;}
const encoder=new TextEncoder(),decoder=new TextDecoder();
// Text multiplied by a format such as '%.5s' is cut or padded. Lengths count bytes, so "§" takes two and a Chinese letter three.
function formatText(format,text){
 const [,left,zero,width,,cut]=/^%(-?)(0?)(\d*)(\.(\d+))?s$/.exec(format);let bytes=encoder.encode(text);
 if(zero&&width&&cut===undefined)return bytes.length>=Number(width)?text:'0';
 if(cut!==undefined&&bytes.length>Number(cut)){bytes=bytes.slice(0,Number(cut));let end=bytes.length,start=end;while(start>0&&(bytes[start-1]&0xc0)===0x80)start--;const lead=bytes[start-1]??0,need=lead>=0xf0?4:lead>=0xe0?3:lead>=0xc0?2:1;if(end-start+1<need)end=start-1;bytes=bytes.slice(0,end);}
 const value=decoder.decode(bytes),pad=' '.repeat(Math.max(0,Number(width||0)-bytes.length));return left?value+pad:pad+value;
}
const isFormat=value=>typeof value==='string'&&/^%-?\d*(?:\.\d+)?s$/.test(value);
// Numbers written as text, and yes or no as 1 or 0.
const numeric=value=>typeof value==='number'?value:typeof value==='boolean'?Number(value):typeof value==='string'&&/^\s*[+-]?(?:\d+\.?\d*|\.\d+)\s*$/.test(value)?Number(value):undefined;
const same=(a,b)=>{if(typeof a===typeof b||typeof a==='boolean'||typeof b==='boolean')return a===b;const x=numeric(a),y=numeric(b);return x!==undefined&&x===y;};
function add(a,b){
 if(typeof a==='string'&&typeof b==='string')return a+b;
 const x=a===''?0:numeric(a),y=b===''?0:numeric(b);return x!==undefined&&y!==undefined?x+y:String(a)+String(b);
}
function subtract(a,b){
 const y=typeof b==='string'?undefined:numeric(b);
 if(typeof a==='string'&&(y===undefined||numeric(a)===undefined))return String(b)===''?a:a.split(String(b)).join('');
 return numeric(a)-numeric(b);
}
function evaluate(t,c,extra){if(t.type==='literal')return t.value;if(t.type==='ref'){if(Object.hasOwn(c,t.value))return c[t.value];if(extra&&Object.hasOwn(extra,t.value))return extra[t.value];throw Error('缺少模拟值 '+t.value)}if(t.type==='unary'){const v=evaluate(t.value,c,extra);return t.op==='not'?!v:-Number(v)}const a=evaluate(t.left,c,extra);if(t.op==='and')return Boolean(a)&&Boolean(evaluate(t.right,c,extra));if(t.op==='or')return Boolean(a)||Boolean(evaluate(t.right,c,extra));const b=evaluate(t.right,c,extra);switch(t.op){case '=':return same(a,b);case '!=':return !same(a,b);case '<':return a<b;case '>':return a>b;case '<=':return a<=b;case '>=':return a>=b;case '+':return add(a,b);case '-':return subtract(a,b);case '*':{if(isFormat(a))return formatText(a,String(b));if(isFormat(b))return formatText(b,String(a));const x=numeric(a),y=numeric(b);if(x===undefined||y===undefined)throw Error('不支持的乘法');return x*y;}case '%':{const x=numeric(a),y=numeric(b);if(!y||x===undefined)throw Error('不支持的取余');return x%y;}case '/':{const x=numeric(a),y=numeric(b);if(x===undefined||y===undefined)throw Error('不支持的除法');if(y===0)throw Error('除数为零');return x/y;}default:throw Error('不支持的运算')}}
// Restricted evaluator: never execute imported scripts or JavaScript expressions.
// `extra` answers for names the context does not have.
export function expression(source,context={},extra){try{if(source.length>16000)throw Error('表达式过长');let tree=cache.get(source);if(!tree){tree=compile(source);if(cache.size>2000)cache.clear();cache.set(source,tree)}return {value:evaluate(tree,context,extra)}}catch(e){return {error:e.message}}}

// Read-only AST for editor analyses; uses the same restricted grammar as preview.
export function expressionTree(source){try{return {tree:compile(source)};}catch(error){return {error:error.message};}}
