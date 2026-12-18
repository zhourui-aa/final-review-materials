// 判分：5 种题型（单选 / 多选 / 判断 / 填空 / 简答）
export function normalizeText(v) {
  return String(v ?? '')
    .replace(/\s+/g, '')
    .replace(/[，,。.；;：:！!？?、（）()【】\[\]「」『』“”"'‘’]/g, '')
    .toLowerCase();
}

export function gradeQuestion(question, userAnswer) {
  const type = question?.type;
  const correct = question?.answer;

  if (type === 'multi_choice') {
    const ua = Array.isArray(userAnswer)
      ? userAnswer
      : typeof userAnswer === 'string' && userAnswer
        ? userAnswer.split(/[,，\s]+/).filter(Boolean)
        : [];
    const a = [...new Set(ua.map((x) => String(x).trim()))].sort().join(',');
    const b = [...new Set((Array.isArray(correct) ? correct : []).map((x) => String(x).trim()))].sort().join(',');
    return a !== '' && a === b;
  }

  if (type === 'judge') {
    const norm = (v) => {
      if (v === true || v === 'T' || v === 'true' || v === '正确') return 'T';
      if (v === false || v === 'F' || v === 'false' || v === '错误') return 'F';
      return String(v ?? '').toUpperCase();
    };
    return norm(userAnswer) === norm(correct);
  }

  if (type === 'fill_blank') {
    const ua = normalizeText(Array.isArray(userAnswer) ? userAnswer.join(' ') : userAnswer);
    return ua !== '' && ua === normalizeText(correct);
  }

  if (type === 'short_answer') {
    const ua = normalizeText(userAnswer);
    const ca = normalizeText(correct);
    if (!ua || !ca) return false;
    return ua === ca || ua.includes(ca);
  }

  // single_choice（默认）
  return String(userAnswer ?? '').trim() === String(correct ?? '').trim();
}
