// Conservative phrase-level hints. Keep the general dictionary entry accessible.
export const glossary = new Map(Object.entries({
  arbitrary:'adj. 任意的，未指定的；武断的，随意的',
  derive:'v. 源自；从…获得；推导出',
  algorithm:'n. 算法，一套解决问题的明确步骤',
  integer:'n. 整数', iteration:'n. 迭代；一次循环', complexity:'n. 复杂性；算法复杂度',
  constant:'n. 常量；adj. 恒定的', variable:'n. 变量；adj. 可变的',
  recursion:'n. 递归', recursive:'adj. 递归的', invariant:'n. 不变量；adj. 不变的',
  function:'n. 函数；功能；v. 运作', input:'n. 输入，输入数据；v. 输入',
  output:'n. 输出，输出结果；v. 输出', runtime:'n. 运行时间；运行环境',
  root:'n. 根；根目录；根源；词根', node:'n. 节点，网络或数据结构中的一个点',
  array:'n. 数组；一系列', parameter:'n. 参数，限定条件', argument:'n. 实参；论点；争论',
  graph:'n. 图，图表；v. 绘图', edge:'n. 边；边缘；优势', path:'n. 路径；途径',
  string:'n. 字符串；一串；细绳', stack:'n. 栈；一叠；v. 堆放',
  implement:'v. 实现，实施；n. 工具', execute:'v. 执行，运行；实施',
  evaluate:'v. 评估；计算表达式的值', assign:'v. 分配，指派；赋值',
  assume:'v. 假设；承担', determine:'v. 确定，查明；决定', verify:'v. 核实，验证',
  constraint:'n. 限制条件，约束', bound:'n. 界限；adj. 受约束的，有义务的',
  maintain:'v. 维护；保持；坚持认为', resolve:'v. 解决；解析；下决心',
  address:'n. 地址；v. 处理，应对；向…讲话', issue:'n. 问题，议题；v. 发放，发布',
  access:'n. 访问权限，入口；v. 访问', permission:'n. 许可，权限',
  credential:'n. 身份凭据，资格证明', authentication:'n. 身份验证，确认用户身份',
  authorization:'n. 授权，确定允许的操作', availability:'n. 可用性；可用时间',
  troubleshoot:'v. 排查并解决故障', restore:'v. 恢复，还原', failed:'adj. 失败的，失效的',
  impact:'n. 影响，冲击；v. 影响', mitigate:'v. 减轻，缓解风险或不利影响',
  investigate:'v. 调查，查明原因', escalate:'v. 提交上级处理；升级，加剧',
  'derive from':'源于，来自', 'follow up on':'跟进处理', 'rule out':'排除某种可能性',
  'time complexity':'时间复杂度', 'root cause':'根本原因',
}))
const patterns = {
  arbitrary:[
    [/\barbitrary\s+(?:\w+\s+)?(?:values?|numbers?|integers?|inputs?|elements?|strings?|lengths?|sizes?|sets?|points?|nodes?|graphs?|orders?|choices?|vertices|vertex|constants?|parameters?)\b/i,'adj. 任意的，未预先指定的','arbitrary values · 任意取值'],
    [/\barbitrary\s+(decisions?|rulings?|punishments?)\b/i,'adj. 武断的，缺少合理依据的','an arbitrary decision · 武断的决定'],
  ],
  derive:[
    [/\bderiv(?:e[sd]?|ing)\s*(?:,[^.!?]{1,110},\s*)?\s*from\b/i,'v. 源自，起源于','derive from · 源自'],
    [/\bderiv(?:e[sd]?|ing)\s+(?:a |the |an )?(?:formula|equation|expression|bound|result|solution)\b/i,'v. 推导出','derive a formula · 推导公式'],
    [/\bderiv(?:e[sd]?|ing)\b.{0,75}\bfrom\b/i,'v. 从…获得或推导出','derive A from B · 从 B 中获得或推导出 A'],
  ],
  issue:[[/\bissu(?:e[sd]?|ing) (?:a |an |the )?(laptop|account|badge|device|certificate|notice)\b/i,'v. 发放，签发'],[/\b(network|technical|login|connection|performance) issues?\b/i,'n. 故障，问题']],
  address:[[/\baddress(?:es|ed|ing)? (the |an? |this |these )?(issue|problem|concern|risk)s?\b/i,'v. 处理，解决'],[/\b(ip|email|memory|network) address/i,'n. 地址']],
  resolve:[[/\bresolve\b.{0,18}\b(hostname|domain|name|dns)\b/i,'v. 解析名称'],[/\bresolv(?:e[sd]?|ing)\b.{0,20}\b(problem|incident|issue|ticket)\b/i,'v. 解决问题或故障']],
  root:[[/\b(?:greek|latin|word) roots?\b/i,'n. 词根'],[/\broot directory/i,'n. 根目录']],
  bound:[[/\b(?:upper|lower) bound/i,'n. 界限','upper bound · 上界 / lower bound · 下界']],
  time:[[/\b(?:running time|time complexity|constant time|linear time)\b/i,'n. 时间，运行耗时']],
  value:[[/\b(?:arbitrary|return|numeric|input|default) values?\b/i,'n. 值，取值']],
  run:[[/\brun(?:s|ning)? (?:the |a )?(?:program|test|script|command|application|code)\b/i,'v. 运行，执行']],
}
export function sense(word,context){
  if(!Object.hasOwn(patterns,word))return null
  const found=patterns[word].find(([regex])=>regex.test(context))
  return found?{meaning:found[1],usage:found[2]||''}:null
}
