// A tie has a deterministic winner, independent of the order of the API response.
export function firstAcceptedByProblem<
  T extends { id: string; problemId: string; verdict: string; createdAt: string | Date },
>(submissions: T[]) {
  const first = new Map<string, T>();
  for (const submission of submissions) {
    if (submission.verdict !== 'AC') continue;
    const previous = first.get(submission.problemId);
    const time = +new Date(submission.createdAt);
    if (
      !previous ||
      time < +new Date(previous.createdAt) ||
      (time === +new Date(previous.createdAt) && submission.id < previous.id)
    )
      first.set(submission.problemId, submission);
  }
  return first;
}
