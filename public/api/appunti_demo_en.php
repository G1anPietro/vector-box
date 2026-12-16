<?php
// public/api/appunti_demo_en.php — English text of the example class; same structure and keys as demoContent() in appunti_demo.php.
function demoContentEn(): array {
    $quizSql = ['questions' => [
        ['topic' => 'Relational model', 'question' => 'What uniquely identifies a row of a table?', 'options' => ['The foreign key', 'The primary key', 'The name of the table', 'The column index'], 'answer' => 1, 'explanation' => 'The primary key is an attribute (or a set of attributes) that never repeats and cannot be NULL.', 'prof' => true],
        ['topic' => 'Relational model', 'question' => 'What is a foreign key for?', 'options' => ['To sort the results', 'To link one table to another', 'To encrypt the data', 'To remove duplicates'], 'answer' => 1, 'explanation' => 'A foreign key refers to the primary key of another table and guarantees referential integrity.'],
        ['topic' => 'SELECT', 'question' => 'Which clause filters rows BEFORE grouping?', 'options' => ['HAVING', 'ORDER BY', 'WHERE', 'LIMIT'], 'answer' => 2, 'explanation' => 'WHERE acts on single rows; HAVING acts on the groups already formed by GROUP BY.', 'prof' => true],
        ['topic' => 'SELECT', 'question' => 'What does SELECT COUNT(*) FROM studenti return?', 'options' => ['The name of the first student', 'The number of rows in the table', 'The sum of the ages', 'An empty table'], 'answer' => 1, 'explanation' => 'COUNT(*) counts all the rows, including those with NULL values.'],
        ['topic' => 'JOIN', 'question' => 'Which JOIN returns only the rows that have a match in both tables?', 'options' => ['LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'CROSS JOIN'], 'answer' => 2, 'explanation' => 'INNER JOIN keeps only the pairs of rows that satisfy the ON condition.', 'prof' => true],
        ['topic' => 'JOIN', 'question' => 'With a LEFT JOIN, what happens to the rows of the left table that have no match?', 'options' => ['They are discarded', 'They stay, with NULL in the columns of the other table', 'It raises an error', 'They are duplicated'], 'answer' => 1, 'explanation' => 'LEFT JOIN always keeps all the rows of the left table.'],
        ['topic' => 'GROUP BY', 'question' => 'Which query gives the number of students per class?', 'options' => ['SELECT classe, COUNT(*) FROM studenti GROUP BY classe', 'SELECT COUNT(*) FROM studenti WHERE classe', 'SELECT classe FROM studenti ORDER BY COUNT(*)', 'SELECT * FROM studenti GROUP classe'], 'answer' => 0, 'explanation' => 'GROUP BY groups the rows by class, and COUNT(*) counts them in each group.'],
        ['topic' => 'Normalization', 'question' => 'A table is in first normal form (1NF) when…', 'options' => ['it has no keys', 'every attribute contains a single atomic value', 'it has no foreign keys', 'it has only one column'], 'answer' => 1, 'explanation' => '1NF requires atomic values: no lists inside a single cell.'],
    ]];
    $quizStoria = ['questions' => [
        ['topic' => 'Causes', 'question' => 'Which event sparked the First World War?', 'options' => ['The invasion of Belgium', 'The assassination in Sarajevo in 1914', 'The sinking of the Lusitania', 'The Russian revolution'], 'answer' => 1, 'explanation' => 'The murder of Archduke Franz Ferdinand in Sarajevo (28 June 1914) set off the system of alliances.', 'prof' => true],
        ['topic' => 'Alliances', 'question' => 'Which countries made up the Triple Entente?', 'options' => ['Germany, Austria, Italy', 'France, Great Britain, Russia', 'France, Germany, Russia', 'Great Britain, Italy, Austria'], 'answer' => 1, 'explanation' => 'France, Great Britain and Russia against the Central Powers.'],
        ['topic' => 'Italy', 'question' => 'When did Italy enter the war?', 'options' => ['August 1914', 'May 1915', 'April 1917', 'November 1918'], 'answer' => 1, 'explanation' => 'With the Treaty of London, Italy sided with the Entente in May 1915.', 'prof' => true],
        ['topic' => 'Trench warfare', 'question' => 'What characterised the fighting on the Western Front?', 'options' => ['Rapid cavalry movements', 'Positional warfare in trenches', 'Naval battles only', 'The absence of machine guns'], 'answer' => 1, 'explanation' => 'Machine guns and barbed wire made quick offensives impossible: the fighting went on for years in the trenches.'],
        ['topic' => 'Conclusion', 'question' => 'Which treaty imposed harsh conditions on Germany in 1919?', 'options' => ['Treaty of Versailles', 'Treaty of London', 'Peace of Westphalia', 'Treaty of Brest-Litovsk'], 'answer' => 0, 'explanation' => 'Versailles: territorial losses, a smaller army and war reparations.'],
    ]];
    $schemaSql = ['title' => 'Relational databases and SQL', 'children' => [
        ['label' => 'Relational model', 'children' => [
            ['label' => 'Table (relation)', 'note' => 'rows = tuples, columns = attributes'],
            ['label' => 'Primary key', 'note' => 'unique, never NULL'],
            ['label' => 'Foreign key', 'note' => 'links two tables'],
        ]],
        ['label' => 'Querying with SELECT', 'children' => [
            ['label' => 'SELECT … FROM', 'children' => [['label' => 'columns and aliases']]],
            ['label' => 'WHERE', 'note' => 'filters the rows'],
            ['label' => 'ORDER BY / LIMIT'],
        ]],
        ['label' => 'JOIN', 'children' => [
            ['label' => 'INNER JOIN', 'note' => 'matches only'],
            ['label' => 'LEFT JOIN', 'note' => 'all the rows of the left table'],
            ['label' => 'ON and table aliases'],
        ]],
        ['label' => 'Aggregations', 'children' => [
            ['label' => 'COUNT, SUM, AVG, MIN, MAX'],
            ['label' => 'GROUP BY'],
            ['label' => 'HAVING', 'note' => 'filters the groups'],
        ]],
        ['label' => 'Normalization', 'children' => [
            ['label' => '1NF: atomic values'],
            ['label' => '2NF: no partial dependencies'],
            ['label' => '3NF: no transitive dependencies'],
        ]],
    ]];
    $schemaOsi = ['title' => 'Newton\'s dynamics', 'children' => [
        ['label' => 'First law', 'note' => 'inertia', 'children' => [['label' => 'zero net force → rest or uniform straight-line motion']]],
        ['label' => 'Second law', 'children' => [['label' => 'F = m · a'], ['label' => 'F and a have the same direction']]],
        ['label' => 'Third law', 'note' => 'action and reaction', 'children' => [['label' => 'equal and opposite forces, acting on different bodies']]],
        ['label' => 'Common forces', 'children' => [['label' => 'Weight P = m · g'], ['label' => 'Normal reaction N'], ['label' => 'Friction', 'note' => 'static ≥ dynamic']]],
    ]];
    $domandeSql = ['domande' => [
        ['domanda' => 'What is the difference between WHERE and HAVING?', 'risposta' => 'WHERE filters the **rows** before grouping; HAVING filters the **groups** after GROUP BY and can use aggregate functions.', 'origine' => 'prof', 'fonte' => '[4]'],
        ['domanda' => 'When do you use a LEFT JOIN instead of an INNER JOIN?', 'risposta' => 'When you also want the rows of the left table that have no match (e.g. customers with no orders): the columns of the other table will be NULL.', 'origine' => 'prof', 'fonte' => '[3]'],
        ['domanda' => 'Why can a primary key not be NULL?', 'risposta' => 'Because it must identify each row uniquely: a NULL value (unknown) identifies nothing.', 'origine' => 'ai', 'fonte' => '[1]'],
        ['domanda' => 'What is referential integrity?', 'risposta' => 'The guarantee that every value of a foreign key really exists as a primary key in the linked table.', 'origine' => 'ai', 'fonte' => '[1]'],
    ]];
    $domandeOsi = ['domande' => [
        ['domanda' => 'What does the law of inertia state?', 'risposta' => 'A body on which the net force is zero stays at rest or keeps moving in a uniform straight line.', 'origine' => 'prof', 'fonte' => '[1]'],
        ['domanda' => 'What is the difference between mass and weight?', 'risposta' => 'Mass (kg) is the amount of matter and does not change; weight (N) is the force with which gravity pulls the body: P = m · g, so it changes from one planet to another.', 'origine' => 'ai', 'fonte' => '[1]'],
    ]];

    return [
        'topics' => [
            'Informatica' => [['Relational databases and SQL', -22, null]],
            'Fisica' => [['Newton\'s laws of motion', -20, null]],
            'Storia' => [['The First World War', -24, null]],
            'Italiano' => [['Luigi Pirandello', -21, null]],
            'Inglese' => [['Present perfect', -15, null]],
            'Matematica' => [['Integrals', -23, null]],
            'Filosofia' => [['Kant and pure reason', -14, null]],
        ],
        // subject => list of [kind, author (index in DEMO_USERS), title, body, which lesson of the subject (0 = oldest shown)]
        'items' => [
            'Informatica' => [
                ['appunti', 0, 'The relational model', "A relational database is made of TABLES (relations). Each row is a TUPLE, each column an ATTRIBUTE.\nPrimary key: uniquely identifies each row; it cannot be NULL and cannot repeat.\nForeign key: an attribute that points to the primary key of another table (e.g. id_classe in studenti → classi). It guarantees referential integrity.\nExample: studenti(id, nome, cognome, id_classe), classi(id, anno, sezione)."],
                ['slide', 1, 'Teacher slides: SELECT and WHERE', "SELECT columns FROM table WHERE condition ORDER BY column LIMIT n;\nOperators: =, <>, <, >, BETWEEN, IN, LIKE ('A%'), IS NULL.\nAlias: SELECT nome AS studente FROM studenti s;"],
                ['appunti', 2, 'JOIN between tables', "INNER JOIN: returns only the rows that have a match in both tables.\nSELECT s.nome, c.sezione FROM studenti s INNER JOIN classi c ON s.id_classe = c.id;\nLEFT JOIN: keeps ALL the rows of the left table; where there is no match it puts NULL.\nRemember to always write the ON condition: without it you get the cartesian product."],
                ['domande', 3, 'Questions asked by the teacher', "- Difference between WHERE and HAVING?\n- When is a LEFT JOIN needed?\n- How do you count the number of students per class?"],
                ['appunti', 4, 'GROUP BY and aggregate functions', "COUNT, SUM, AVG, MIN, MAX work on several rows and return a single value.\nSELECT id_classe, COUNT(*) FROM studenti GROUP BY id_classe HAVING COUNT(*) > 20;\nEvery column in the SELECT that is not aggregated must appear in the GROUP BY."],
            ],
            'Fisica' => [
                ['appunti', 1, 'The three laws of dynamics', "1st law (inertia): if the net force is zero, the body stays at rest or moves in a uniform straight line.\n2nd law: F = m·a. The net force gives the body an acceleration that is proportional to it and in the same direction.\n3rd law (action and reaction): if A exerts a force on B, B exerts on A a force that is equal and opposite."],
                ['slide', 0, 'Slide: weight and friction', "Weight P = m·g (g ≈ 9.8 m/s²). Static friction: Fa ≤ μs·N; dynamic friction: Fd = μd·N, usually smaller than the static one."],
            ],
            'Storia' => [
                ['appunti', 2, 'The causes of the Great War', "Deep causes: imperialist rivalries, nationalisms, the arms race, the system of alliances (Triple Alliance and Triple Entente).\nImmediate cause: the assassination in Sarajevo, 28 June 1914. Austria declares war on Serbia, and the alliances do the rest."],
                ['libro', 3, 'Textbook: chapter 14 (summary)', "The Western Front gets stuck in 1914: trench warfare, machine guns, gas. Italy enters the war on 24 May 1915 with the Entente (Treaty of London)."],
                ['appunti', 0, 'The turning point of 1917', "1917: Russia leaves the war after the revolution; the United States joins the Entente. Caporetto (October): a serious Italian defeat. 1918: armistice; 1919: Treaty of Versailles."],
            ],
            'Italiano' => [
                ['appunti', 4, 'Pirandello: the poetics of humour', "Humour = 'feeling of the opposite': behind the laughter there is the reflection that grasps the contradiction.\nThe example of the old lady with too much make-up: first you laugh (perception of the opposite), then you feel pity (feeling of the opposite).\nThemes: the mask, the crisis of identity, the form that imprisons life."],
                ['libro', 1, 'The late Mattia Pascal (plot)', "Mattia Pascal, believed dead, takes on the identity of Adriano Meis but discovers that without documents he cannot live. He goes back home: 'the late Mattia Pascal'."],
            ],
            'Matematica' => [
                ['appunti', 3, 'Indefinite integrals', "The indefinite integral of f(x) is the set of all antiderivatives: ∫f(x)dx = F(x) + c.\n∫x^n dx = x^(n+1)/(n+1) + c (n ≠ −1); ∫1/x dx = ln|x| + c; ∫e^x dx = e^x + c."],
                ['prova', 2, 'Practice exercises', "Compute: ∫(3x² − 2x + 1)dx; ∫(1/x + e^x)dx; ∫cos(x)dx."],
            ],
            'Inglese' => [
                ['appunti', 1, 'Present perfect', "Form: have/has + past participle. Uses: experience (I have visited London), recent actions with a result now, unfinished time (this week). Signal words: ever, never, already, yet, just, since, for."],
            ],
            'Filosofia' => [
                ['appunti', 3, 'Kant: the Copernican revolution', "In the Critique of Pure Reason Kant moves the centre of knowledge: it is not the subject that adapts to objects, but objects (as phenomena) that adapt to the forms of the subject.\nPhenomenon = the thing as it appears; noumenon (thing in itself) = what remains unknowable.\nA priori forms: space and time (sensibility) and the 12 categories (understanding)."],
            ],
        ],
        // lesson documents (Markdown), made from the notes above: subject => [lesson index => [title, markdown]]
        'lesson_docs' => [
            'Informatica' => [
                2 => ["# JOIN between tables\n\nA **JOIN** combines the rows of two tables based on a condition, usually the equality between a foreign key and a primary key.\n\n## INNER JOIN\nReturns only the rows with a match in both tables.\n\n```sql\nSELECT s.nome, c.sezione\nFROM studenti s\nINNER JOIN classi c ON s.id_classe = c.id;\n```\n\n## LEFT JOIN\nKeeps **all** the rows of the left table; where there is no match, the columns of the other table are `NULL`. Useful for finding, for example, the classes with no students.\n\n## To remember\n- Always write the `ON` condition: without it you get the cartesian product.\n- Use aliases (`s`, `c`) so you don't repeat the table name.\n- *The teacher asked:* when is a LEFT JOIN needed? [3]", $domandeSql, $schemaSql],
                4 => ["# GROUP BY and aggregations\n\nAggregate functions (**COUNT, SUM, AVG, MIN, MAX**) work on several rows and return a single value.\n\n```sql\nSELECT id_classe, COUNT(*) AS studenti\nFROM studenti\nGROUP BY id_classe\nHAVING COUNT(*) > 20;\n```\n\n- **GROUP BY** forms the groups.\n- **WHERE** filters the rows *before* the groups; **HAVING** filters the groups *after*.\n- Every column in the `SELECT` that is not aggregated must appear in the `GROUP BY`. [5]", null, null],
            ],
            'Fisica' => [
                0 => ["# The three laws of dynamics\n\n**1st law (inertia).** If the net force on a body is zero, the body stays at rest or moves in a uniform straight line.\n\n**2nd law.** **F = m · a**: the acceleration is proportional to the net force and has the same direction; for the same force, more mass means less acceleration.\n\n**3rd law (action and reaction).** If A exerts a force on B, B exerts on A a force of equal magnitude and opposite direction. The two forces act on **different** bodies, so they do not cancel out.\n\n| Force | Formula |\n|---|---|\n| Weight | P = m · g |\n| Dynamic friction | Fd = μd · N |\n\nThe mass (kg) does not change; the weight (N) depends on gravity. [1] [2]", $domandeOsi, $schemaOsi],
            ],
            'Storia' => [
                0 => ["# The causes of the First World War\n\n**Deep causes**\n- imperialist and commercial rivalry between the European powers;\n- nationalisms (especially in the Balkans);\n- the arms race;\n- two blocs of alliances: Triple Alliance (Germany, Austria-Hungary, Italy) and Triple Entente (France, Great Britain, Russia).\n\n**Immediate cause**: the assassination in Sarajevo (28 June 1914) of Archduke Franz Ferdinand. Austria attacks Serbia and the system of alliances drags all of Europe into the war. [1]", null, null],
            ],
            'Italiano' => [
                0 => ["# Pirandello and humour\n\nFor Pirandello, **humour** comes from the *feeling of the opposite*: faced with an old lady wearing too much make-up, you first laugh (**perception of the opposite**), then reflection makes you understand her suffering and the laughter turns into pity (**feeling of the opposite**).\n\nRecurring themes: the **mask**, the crisis of identity, the conflict between *form* and *life*. In the novel *Il fu Mattia Pascal* (The Late Mattia Pascal) the protagonist changes identity but discovers he cannot live without a social form. [1] [2]", null, null],
            ],
        ],
        'event_docs' => [
            'Informatica' => [
                'completo' => "# Informatica test — full handout\n\n## 1. The relational model\nA relational database is a set of **tables**. Each row is a *tuple*, each column an *attribute*.\n- **Primary key**: identifies the row; unique, never `NULL`.\n- **Foreign key**: points to the primary key of another table and guarantees **referential integrity**.\n\n## 2. SELECT\n`SELECT columns FROM table WHERE condition ORDER BY column LIMIT n;`\nOperators: `=`, `<>`, `BETWEEN`, `IN`, `LIKE`, `IS NULL`.\n\n## 3. JOIN\n- **INNER JOIN**: only the matches.\n- **LEFT JOIN**: all the rows of the left table, `NULL` where the other is missing.\n- Always write `ON`, otherwise you get the cartesian product.\n\n## 4. Aggregations\n`COUNT, SUM, AVG, MIN, MAX` + `GROUP BY` (forms the groups) + `HAVING` (filters the groups). `WHERE` filters the rows first.\n\n## 5. Normalization\n- **1NF**: atomic values.\n- **2NF**: no partial dependency on the key.\n- **3NF**: no transitive dependency.\n\n## Questions asked by the teacher\n- Difference between WHERE and HAVING? → see point 4.\n- When is a LEFT JOIN needed? → see point 3.",
                'riassunto' => "# Summary — Databases and SQL\n\n- A **relational database** = tables linked by **keys** (primary: unique; foreign: links).\n- **SELECT … FROM … WHERE … ORDER BY** to query.\n- **INNER JOIN** = matches only; **LEFT JOIN** = all the rows of the left table.\n- **GROUP BY** + functions (COUNT, SUM, AVG…) for totals; **HAVING** filters the groups, **WHERE** the rows.\n- **Normalizing** (1NF, 2NF, 3NF) avoids repetitions and anomalies.",
                'scheda' => "# Quick card — SQL\n\n- PK = unique, never NULL\n- FK = points to the PK of another table\n- WHERE → rows; HAVING → groups\n- INNER JOIN = intersection; LEFT JOIN = everything on the left\n- All non-aggregated columns go in the GROUP BY\n- 1NF atomic · 2NF no partial dep. · 3NF no transitive dep.",
                'preparazione' => "# How to prepare for the SQL test\n\n**What to study (in order)**\n1. Keys and the relational model (1 evening).\n2. SELECT, WHERE, ORDER BY: write 5 queries by hand.\n3. JOIN: draw two tables and predict the result before running it.\n4. GROUP BY and HAVING: the difference from WHERE is a typical question from the teacher.\n\n**Common mistakes**\n- forgetting `ON` in the JOIN;\n- putting non-aggregated columns in the SELECT that are not in the GROUP BY;\n- using `= NULL` instead of `IS NULL`.\n\n**Before the test**: redo the quiz and the quick card.",
            ],
            'Storia' => [
                'riassunto' => "# Summary — The First World War\n\n- **Causes**: imperialisms, nationalisms, arms, alliances. **Spark**: Sarajevo, 28 June 1914.\n- **Blocs**: Entente (France, GB, Russia) against the Central Powers (Germany, Austria-Hungary).\n- **Trench warfare** on the Western Front.\n- **Italy**: neutral, then at war on 24 May 1915 (Treaty of London); Caporetto 1917; victory at Vittorio Veneto 1918.\n- **1917**: Russia leaves, the USA enters. **1919**: Treaty of Versailles.",
                'scheda' => "# Quick card — The First World War\n\n- 28/6/1914 Sarajevo\n- 24/5/1915 Italy at war\n- 1917 Russia out, USA in, Caporetto\n- 11/11/1918 armistice\n- 1919 Versailles",
            ],
        ],
        'event_quiz' => ['Informatica' => $quizSql, 'Storia' => $quizStoria],
        'event_schema' => ['Informatica' => $schemaSql],
    ];
}
