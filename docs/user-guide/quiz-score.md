# Quiz Score

Quiz Score is a Pro display field for surveys and quizzes. It does not collect
an answer itself; it scores answers from other fields.

In the field settings, add scoring rules such as:

```json
[{"field":"q1","answers":["correct"],"points":1}]
```

Add result bands to show a message at the end of the quiz:

```json
[{"min":0,"label":"Keep practicing"},{"min":3,"label":"Great job"}]
```

The score updates as visitors answer questions. On submission, ChargeForms
recomputes the score from the saved rule set and submitted answers; the browser
cannot overwrite the authoritative result.
