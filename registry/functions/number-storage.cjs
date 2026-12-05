'use strict';
const INLINE_DIGITS=4096;
function numberStorage(digits){
  if(!Number.isSafeInteger(digits)||digits<1)throw new RangeError('Digit count must be a positive integer.');
  return digits<=INLINE_DIGITS?'inline':'file';
}
module.exports={INLINE_DIGITS,numberStorage};
