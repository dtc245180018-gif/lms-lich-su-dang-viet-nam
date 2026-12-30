function adminDashboard() {
  app.replaceChildren();
  const hero = el('section', null, 'hero');
  hero.append(el('div', 'QUẢN TRỊ HỌC PHẦN', 'eyebrow'), el('h1', 'Ngân hàng câu hỏi'), el('div', '6 bài học · 247 câu có đáp án'), el('div', null, 'rings'));

  const panel = el('section', null, 'panel');
  const label = el('label', 'Chọn bài học');
  const lessons = el('select');
  bank.forEach((_, i) => lessons.add(new Option('Bài ' + (i + 1) + ' · ' + titles[i], i)));
  label.append(lessons);
  const result = el('p', null, 'sub');
  const questions = el('div');
  panel.append(label, result, questions);
  app.append(hero, panel);

  function showLesson() {
    const i = Number(lessons.value);
    result.textContent = 'Học viên trên trình duyệt này · ' + Object.entries(modes).map(([key,title]) => {
      const attempt=record[slot(i,key)];
      const st=stats(i,attempt);
      return title + ' · ' + (attempt?.done ? grade(st) + ' (' + st.score + '/' + st.total + ' câu đúng)' : st.count + '/' + st.total + ' câu đã trả lời');
    }).join(' | ');
    questions.replaceChildren();
    for (const q of bank[i]) {
      const item = el('details', null, 'row');
      item.append(el('summary', 'Câu ' + q.n + ' · ' + q.prompt));
      if (q.type === 'missing') item.append(el('p', 'Chưa tính điểm.'));
      else if (q.labels) q.labels.forEach((label, index) => item.append(el('p', label + ' → ' + q.options[q.key[index]])));
      else if (q.type === 'fill') item.append(el('p', 'Đáp án đúng: ' + q.key));
      else q.options.forEach((option, index) => item.append(el('p', (q.key.includes(index) ? '✓ ' : '') + String.fromCharCode(65 + index) + '. ' + option)));
      questions.append(item);
    }
  }
  lessons.onchange = showLesson;
  showLesson();
}
