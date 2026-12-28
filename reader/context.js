const segment = new Intl.Segmenter('en', { granularity: 'sentence' })
const finished = s => /[.!?。！？:;]["'’”)]*$/.test(s)
const continuation = s => /^[a-z(“‘"—,]/.test(s)
const clean = s => s.replace(/-\u00ad/g,'').replace(/\s+/g,' ').trim()

// Use PDF coordinates only for the boundary text. Never reflow the visible page.
export function body(items) {
  const rows = []
  let line
  for (const item of items) {
    if (item.str) {
      const y = item.transform[5]
      if (!line || Math.abs(line.y-y) > item.height * .65) {
        line = { y, height:item.height, text:'' }
        rows.push(line)
      }
      line.text += item.str
    }
    if (item.hasEOL) line = null
  }
  const gap = (a,b) => Math.abs(a.y-b.y)>2*Math.max(a.height,b.height)
  for (const numeric of [true,false]) {
    for (const first of [true,false]) {
      if (rows.length < 2) break
      const edge=rows.at(first?0:-1), adjacent=rows.at(first?1:-2)
      const skip = numeric ? /^\s*\d+\s*$/.test(edge.text)
        : edge.text.length<72 && gap(edge,adjacent)
      if(skip) first ? rows.shift() : rows.pop()
    }
  }
  return clean(rows.map(r=>r.text.trim()).join('\n').replace(/-\n(?=[a-z])/g,''))
}

export async function boundaries(doc,index,items) {
  const current = body(items)
  const neighbor = async n => {
    try {
      const page=await doc.getPage(n)
      return body((await page.getTextContent()).items)
    } catch { return '' }
  }
  let next='', previous=''
  if(current && index<doc.numPages && !finished(current)) {
    const s=await neighbor(index+1)
    if(continuation(s)) next=segment.segment(s).containing(0)?.segment.trim() || ''
  }
  if(index>1 && continuation(current)) {
    const s=await neighbor(index-1)
    if(s && !finished(s)) previous=segment.segment(s).containing(s.length-1)?.segment.trim() || ''
  }
  return {current:compact(current),next,previous}
}
const join = (a,b) => a.endsWith('-') && /^[a-z]/.test(b) ? a.slice(0,-1)+b : a+' '+b
export function extend(text,{current,next,previous}) {
  const s=clean(text)
  const edge=current, match=compact(s)
  let result=s
  if(previous && edge.startsWith(match)) result=join(previous,result)
  if(next && edge.endsWith(match)) result=join(result,next)
  return result
}
const compact=t=>t.replace(/\s/g,'')
