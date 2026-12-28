// Approximate broad US transcription. CMUdict supplies phonemes and stress,
// but no syllable boundaries. Use the longest common English onset cluster.
const phonemes = {
  AA:'ɑ', AE:'æ', AH:'ʌ', AO:'ɔ', AW:'aʊ', AY:'aɪ', EH:'ɛ', ER:'ɝ',
  EY:'eɪ', IH:'ɪ', IY:'i', OW:'oʊ', OY:'ɔɪ', UH:'ʊ', UW:'u',
  B:'b', CH:'tʃ', D:'d', DH:'ð', F:'f', G:'ɡ', HH:'h', JH:'dʒ',
  K:'k', L:'l', M:'m', N:'n', NG:'ŋ', P:'p', R:'ɹ', S:'s',
  SH:'ʃ', T:'t', TH:'θ', V:'v', W:'w', Y:'j', Z:'z', ZH:'ʒ',
}
const clusters = new Set('bl br dr fl fr gl gr kl kr kw pl pr sk sl sm sn sp st sw tr tw shr thr spl spr str skr skw'.split(' '))
export function transcribe(value) {
  if(!value)return ''
  const parts=value.split(' ')
  const output=[], stress=[]
  let last=-1, syllables=0
  for(const [i,s] of parts.entries()){
    const code=s.replace(/[012]$/,'')
    if(!phonemes[code])return ''
    output.push(s==='AH0'?'ə':s==='ER0'?'ɚ':phonemes[code])
    if(!/[012]$/.test(s))continue
    syllables++
    if(!s.endsWith('0')){
      let start=last<0?0:i
      if(last>=0){
        for(let j=Math.max(i-3,last+1);j<i;j++){
          if(clusters.has(parts.slice(j,i).join('').toLowerCase()) ||
             (j===i-1&&parts[j]!=='NG')){start=j;break}
        }
      }
      stress.push([start,s.endsWith('1')?'ˈ':'ˌ'])
    }
    last=i
  }
  if(syllables>1)for(const [index,mark] of stress)output[index]=mark+output[index]
  return output.join('')
}
