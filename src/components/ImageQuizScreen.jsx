import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeAnswer } from '../utils/normalizeAnswer';
import { anatomyStructures, muscleStructures } from '../data/anatomyData';
import AnatomyViewer from './AnatomyViewer';

const buildEmptyMultiState = (answers = []) => Object.fromEntries(
  answers.map((_, index) => [index + 1, ''])
);

const buildEmptyMultiStatus = (answers = []) => Object.fromEntries(
  answers.map((_, index) => [index + 1, null])
);

const uniqueNormalizedAnswers = (answers = []) => [...new Set(
  answers.map(normalizeAnswer).filter(Boolean)
)];

export default function ImageQuizScreen({ game, onBack, onFinish }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [input, setInput] = useState('');
  const inputRef = useRef(null);
  const [selectedOptions, setSelectedOptions] = useState([]);
  const [multiInputs, setMultiInputs] = useState(() => buildEmptyMultiState(game?.customQuiz?.[0]?.answers || []));
  const [multiStatus, setMultiStatus] = useState(() => buildEmptyMultiStatus(game?.customQuiz?.[0]?.answers || []));
  const [feedback, setFeedback] = useState(null);
  const [answerError, setAnswerError] = useState('');
  const [resultSummary, setResultSummary] = useState({ correct: 0, incorrect: 0, shownAnswers: 0 });

  const current = game?.customQuiz?.[currentIndex];
  const isImageIdentificationQuestion = current?.type === 'image_identification'
    && Array.isArray(current.answers);
  const isMultiAnswerQuestion = current?.type === 'multiple' || isImageIdentificationQuestion;
  const isMultipleChoiceQuestion = current?.type === 'multiple_choice';
  const totalAnswerCount = game?.customQuiz?.reduce((total, question) => {
    const hasMultipleFields = question.type === 'multiple'
      || (question.type === 'image_identification' && Array.isArray(question.answers));
    return total + (hasMultipleFields ? Math.max(question.answers.length, 1) : 1);
  }, 0) ?? 0;
  const multipleChoiceAnswers = isMultipleChoiceQuestion
    ? (current.acceptedAnswers?.length ? current.acceptedAnswers : [current.answer]).filter(Boolean)
    : [];
  const normalizedCorrectAnswers = uniqueNormalizedAnswers(multipleChoiceAnswers);
  const hasMultipleCorrectAnswers = normalizedCorrectAnswers.length > 1;
  const isModelQuestion = current?.type === 'model';
  const is3DIdentificationQuestion = current?.type === '3d_model_identification';
  const identifiedBone = is3DIdentificationQuestion
    ? anatomyStructures.find((structure) => structure.id === current.prompt)
    : null;
  const identifiedMuscle = is3DIdentificationQuestion
    ? muscleStructures.find((structure) => structure.id === current.prompt)
    : null;
  const identifiedStructure = identifiedBone || identifiedMuscle;
  const identifiedModelFile = identifiedBone ? 'skeleton.glb' : 'muscles.glb';
  const isLastQuestion = currentIndex === (game?.customQuiz?.length || 1) - 1;
  const answerPrompt = is3DIdentificationQuestion
    ? 'Identifique a estrutura destacada no modelo 3D.'
    : current?.isCreatedQuiz
    ? current.question
    : isModelQuestion
    ? current.question
    : current?.id === 'vestibulo-da-boca'
    ? 'espaço entre os dentes/gengivas e as paredes da boca.'
    : current?.id === 'cavidade-propria-da-boca'
      ? 'parte interna da boca, limitada pelos dentes e pela arcada alveolar.'
      : current?.id === 'istmo-das-fauces'
        ? 'passagem que comunica a boca com a faringe.'
        : isMultiAnswerQuestion
          ? 'Identifique cada estrutura indicada na imagem.'
          : 'Observe a imagem e confie no que você sabe.';
  const correctAnswer = is3DIdentificationQuestion
    ? identifiedStructure?.nome || current?.answer || current?.prompt
    : isMultipleChoiceQuestion
      ? multipleChoiceAnswers.join(' / ')
    : isMultiAnswerQuestion
      ? current.answers.map((item, index) => {
          const acceptedAnswers = item.acceptedAnswers?.length ? item.acceptedAnswers : [item.answer];
          return `${item.label || `Estrutura ${index + 1}`}: ${acceptedAnswers.filter(Boolean).join(' / ')}`;
        }).join(' • ')
      : (current?.acceptedAnswers?.length ? current.acceptedAnswers : [current?.answer]).filter(Boolean).join(' / ');
  const progress = useMemo(() => {
    if (!game?.customQuiz?.length) return 0;
    return ((currentIndex + 1) / game.customQuiz.length) * 100;
  }, [currentIndex, game]);

  useEffect(() => {
    if (!current) {
      return undefined;
    }

    setMultiInputs(buildEmptyMultiState(current.answers || []));
    setMultiStatus(buildEmptyMultiStatus(current.answers || []));
    setInput('');
    setSelectedOptions([]);
    setFeedback(null);
    setAnswerError('');
    if (current.type !== 'multiple_choice') inputRef.current?.focus();
    return undefined;
  }, [currentIndex, current?.id]);

  const submitAnswer = (event) => {
    event.preventDefault();

    if (isMultiAnswerQuestion) {
      const expectedFields = current.answers.length;
      const values = Array.from({ length: expectedFields }, (_, index) => (multiInputs[index + 1] || '').trim());
      if (values.some((value) => !value)) {
        setAnswerError(`Preencha os ${expectedFields} campos de resposta antes de continuar.`);
        return;
      }

      const nextStatus = {};
      current.answers.forEach((item, index) => {
        const acceptedAnswers = item.acceptedAnswers || [item.answer];
        const hasCorrectValue = acceptedAnswers.some(
          (answer) => normalizeAnswer(values[index]) === normalizeAnswer(answer)
        );
        nextStatus[index + 1] = hasCorrectValue ? 'correct' : 'incorrect';
      });

      const isCorrect = Object.values(nextStatus).every((status) => status === 'correct');
      const correctCount = Object.values(nextStatus).filter((status) => status === 'correct').length;
      const incorrectCount = Object.values(nextStatus).filter((status) => status === 'incorrect').length;
      setMultiStatus(nextStatus);
      setAnswerError('');
      setFeedback(isCorrect ? 'correct' : 'incorrect');
      setResultSummary((previous) => ({
        ...previous,
        correct: previous.correct + correctCount,
        incorrect: previous.incorrect + incorrectCount,
      }));
      return;
    }

    if (isMultipleChoiceQuestion) {
      const selectedValues = selectedOptions
        .map((optionIndex) => current.options?.[optionIndex])
        .filter(Boolean);
      if (!selectedValues.length) {
        setAnswerError('Selecione pelo menos uma alternativa antes de continuar.');
        return;
      }

      setAnswerError('');
      const normalizedSelectedAnswers = uniqueNormalizedAnswers(selectedValues);
      const isCorrect = normalizedSelectedAnswers.length === normalizedCorrectAnswers.length
        && normalizedCorrectAnswers.every((answer) => normalizedSelectedAnswers.includes(answer));
      setFeedback(isCorrect ? 'correct' : 'incorrect');
      setResultSummary((previous) => ({
        ...previous,
        correct: previous.correct + (isCorrect ? 1 : 0),
        incorrect: previous.incorrect + (isCorrect ? 0 : 1),
      }));
      return;
    }

    const trimmed = input.trim();
    if (!trimmed) {
      setAnswerError('Digite uma resposta antes de continuar.');
      return;
    }

    setAnswerError('');
    const acceptedAnswers = current.acceptedAnswers || [current.answer];
    const isCorrect = acceptedAnswers.some(
      (answer) => normalizeAnswer(trimmed) === normalizeAnswer(answer)
    );
    setFeedback(isCorrect ? 'correct' : 'incorrect');
    setResultSummary((previous) => ({
      ...previous,
      correct: previous.correct + (isCorrect ? 1 : 0),
      incorrect: previous.incorrect + (isCorrect ? 0 : 1),
    }));
  };

  const revealAnswer = () => {
    if (feedback) return;
    setAnswerError('');
    if (isMultiAnswerQuestion) {
      setMultiStatus(Object.fromEntries(
        current.answers.map((_, index) => [index + 1, 'revealed'])
      ));
    }
    setFeedback('revealed');
    setResultSummary((previous) => ({
      ...previous,
      shownAnswers: previous.shownAnswers + (isMultiAnswerQuestion ? current.answers.length : 1),
    }));
  };

  const handleNext = () => {
    if (!feedback) return;
    if (!isLastQuestion) {
      setCurrentIndex((index) => index + 1);
      setInput('');
      setMultiInputs(buildEmptyMultiState(current.answers));
      setMultiStatus(buildEmptyMultiStatus(current.answers));
      setFeedback(null);
      setAnswerError('');
      return;
    }

    const finalSummary = {
      correct: resultSummary.correct,
      incorrect: resultSummary.incorrect,
      shownAnswers: resultSummary.shownAnswers,
      total: totalAnswerCount,
    };

    onFinish({
      ...finalSummary,
      percentage: finalSummary.total
        ? Math.round((finalSummary.correct / finalSummary.total) * 100)
        : 0,
    });
  };

  useEffect(() => {
    if (!feedback) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== 'Enter' || event.repeat) return;
      event.preventDefault();
      handleNext();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feedback, handleNext]);

  if (!current) return null;

  return (
    <main className="game-page page-enter">
      <div className="game-topbar">
        <button className="back-link" onClick={onBack}>← Sair da rodada</button>
        <div className="progress-copy"><span>QUESTÃO {String(currentIndex + 1).padStart(2, '0')}</span><strong>{String(game.customQuiz.length).padStart(2, '0')}</strong></div>
      </div>
      <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>

      <div className={`game-layout ${current?.type === 'open_text' || current?.type === 'multiple_choice' || isImageIdentificationQuestion ? 'single-column-quiz' : ''}`}>
        {current?.type !== 'open_text' && current?.type !== 'multiple_choice' && (
          <section className="viewer-column">
            {is3DIdentificationQuestion
              ? identifiedStructure
                ? <AnatomyViewer
                    key={identifiedModelFile}
                    structure={identifiedStructure}
                    modelFile={identifiedModelFile}
                    defaultTransparentMode={Boolean(identifiedMuscle)}
                  />
                : <div className="viewer-shell image-quiz-shell">A estrutura desta pergunta não foi encontrada.</div>
              : isModelQuestion
                ? <AnatomyViewer structure={current} modelFile={current.modelFile} />
                : <div className="viewer-shell image-quiz-shell"><img src={current.image} alt={current.question} className="image-quiz-image" /></div>}
          </section>
        )}

        <section className="answer-column">
          <p className="eyebrow">Identificação anatômica</p>
          <h1>{isMultipleChoiceQuestion
            ? hasMultipleCorrectAnswers ? 'Quais alternativas são corretas?' : 'Qual alternativa é a correta?'
            : <>Qual é esta <em>estrutura?</em></>}</h1>
          <p className="answer-prompt">{answerPrompt}</p>

          <form onSubmit={submitAnswer} className="answer-form">
            {isMultipleChoiceQuestion ? (
              <div
                className="multiple-choice-answer-list"
                role="group"
                aria-label={hasMultipleCorrectAnswers ? 'Selecione todas as alternativas corretas' : 'Selecione uma alternativa'}
              >
                {hasMultipleCorrectAnswers && <p className="multiple-choice-selection-hint">Selecione todas as alternativas corretas.</p>}
                {current.options?.map((option, index) => (
                  <button
                    key={`${current.id}-option-${index}`}
                    type="button"
                    className={`multiple-choice-answer ${selectedOptions.includes(index) ? 'selected' : ''} ${feedback ? (normalizedCorrectAnswers.includes(normalizeAnswer(option)) ? 'correct' : selectedOptions.includes(index) && feedback !== 'revealed' ? 'incorrect' : '') : ''}`}
                    aria-pressed={selectedOptions.includes(index)}
                    onClick={() => {
                      if (feedback) return;
                      setSelectedOptions((previous) => {
                        if (!hasMultipleCorrectAnswers) return [index];
                        return previous.includes(index)
                          ? previous.filter((selectedIndex) => selectedIndex !== index)
                          : [...previous, index];
                      });
                      setAnswerError('');
                    }}
                    disabled={Boolean(feedback)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : !isMultiAnswerQuestion ? (
              <>
                <label htmlFor="image-quiz-answer">Sua resposta</label>
                <input
                  id="image-quiz-answer"
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) => {
                    setInput(event.target.value);
                    if (feedback) setFeedback(null);
                    if (answerError) setAnswerError('');
                  }}
                  placeholder={current?.type === 'open_text' ? 'Digite sua resposta' : 'Digite o nome da estrutura'}
                  disabled={Boolean(feedback)}
                  aria-invalid={Boolean(answerError)}
                  aria-describedby={answerError ? 'image-answer-error' : undefined}
                />
              </>
            ) : (
              <div className="multi-answer-list">
                {current.answers.map((item, index) => {
                  const acceptedAnswers = item.acceptedAnswers?.length ? item.acceptedAnswers : [item.answer];
                  const status = multiStatus[index + 1];
                  return (
                  <div key={item.position ?? item.label ?? index} className="multi-answer-item">
                    <label htmlFor={`image-quiz-answer-${index + 1}`}>{item.label || `${index + 1}.`}</label>
                    <input
                      id={`image-quiz-answer-${index + 1}`}
                      ref={index === 0 ? inputRef : undefined}
                      type="text"
                      value={multiInputs[index + 1]}
                      className={status === 'correct' ? 'field-correct' : status === 'incorrect' ? 'field-incorrect' : ''}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        setMultiInputs((previous) => ({ ...previous, [index + 1]: nextValue }));
                        if (feedback) setFeedback(null);
                        if (answerError) setAnswerError('');
                      }}
                      placeholder={item.label}
                      disabled={Boolean(feedback)}
                      aria-invalid={Boolean(answerError)}
                      aria-describedby={answerError ? 'image-answer-error' : undefined}
                    />
                    {status && (
                      <div className={`multi-answer-feedback ${status}`} role="status">
                        <strong>{status === 'correct' ? 'Correto' : status === 'incorrect' ? 'Incorreto' : 'Resposta revelada'}</strong>
                        <small>Respostas aceitas: {acceptedAnswers.filter(Boolean).join(', ') || item.label || `${index + 1}.`}</small>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}

            {answerError && <small id="image-answer-error" className="answer-error" role="alert">{answerError}</small>}

            {feedback && (
              <div className={`feedback ${feedback}`} role="status">
                <span>{feedback === 'correct' ? '✓' : feedback === 'revealed' ? '↗' : '×'}</span>
                <div>
                  <strong>{feedback === 'correct' ? 'Correto!' : feedback === 'revealed' ? 'Resposta revelada' : 'Resposta incorreta'}</strong>
                  {feedback !== 'correct' && !isMultiAnswerQuestion && (
                    <small>
                      Resposta correta: {correctAnswer}
                    </small>
                  )}
                </div>
              </div>
            )}

            <div className="button-row">
              {!feedback ? (
                isMultipleChoiceQuestion ? (
                  <button type="submit" className="primary-button">Confirmar alternativa <span>↗</span></button>
                ) : (
                  <button type="submit" className="primary-button">Responder <span>↗</span></button>
                )
              ) : (
                <button type="button" className="primary-button" onClick={handleNext}>{isLastQuestion ? 'Finalizar' : 'Próxima questão'} <span>→</span></button>
              )}
              {!feedback && <button type="button" className="text-button muted answer-reveal-toggle" onClick={revealAnswer}>Mostrar resposta</button>}
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
