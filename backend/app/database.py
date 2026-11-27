"""SQLite schema, connection management, curated materials seed, and detailed weekly templates."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Iterator

from .config import get_db_path

# Curated free & official study materials + PDF placeholders (28 items)
SEED_MATERIALS: list[dict] = [
    # --- Inglês (8) ---
    {
        "slug": "quanta-magazine",
        "title": "Quanta Magazine",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Reading Científico",
        "kind": "link",
        "url": "https://www.quantamagazine.org",
        "how_to_use": "Ler 3 parágrafos por sessão, identificar sujeito/verbo principal em frases longas e anotar 5 palavras úteis no Anki.",
        "where_to_use": "Terça e Quinta · Ritual de Inglês (Reading técnico/acadêmico)",
    },
    {
        "slug": "sciencedaily",
        "title": "ScienceDaily",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Notícias Científicas TOEFL/DET",
        "kind": "link",
        "url": "https://www.sciencedaily.com",
        "how_to_use": "Escolher 1 notícia curta de Computer Science ou Physics, ler em 5 min e escrever um resumo de 3 frases sem tradutor.",
        "where_to_use": "Terça e Sexta · Ritual de Inglês (Reading + Resumo)",
    },
    {
        "slug": "phys-org",
        "title": "Phys.org — Physics & Tech News",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Física & Computação",
        "kind": "link",
        "url": "https://phys.org",
        "how_to_use": "Ler 1 artigo curto sobre simulação, energia ou física aplicada e gravar um áudio de 45s explicando a ideia (método P.R.E.P.).",
        "where_to_use": "Quarta e Quinta · Ritual de Inglês (Speaking / Reading)",
    },
    {
        "slug": "arxiv-comp-ph",
        "title": "arXiv — Computational Physics",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Abstracts Acadêmicos",
        "kind": "link",
        "url": "https://arxiv.org/list/physics.comp-ph/recent",
        "how_to_use": "Ler 2 abstracts na semana destacando 4 blocos: research question, method, main result e limitation.",
        "where_to_use": "Quinta · Ritual de Inglês (Reading acadêmico + Sintaxe)",
    },
    {
        "slug": "det-practice",
        "title": "Duolingo English Test — Practice",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Simulados Gratuitos",
        "kind": "link",
        "url": "https://englishtest.duolingo.com",
        "how_to_use": "Fazer prática gratuita de 15–30 min focando em Read & Complete e fala espontânea de 35–45s sem roteiro.",
        "where_to_use": "Sábado · Ritual de Inglês (Calibração de formato)",
    },
    {
        "slug": "toefl-testready",
        "title": "TOEFL TestReady — Portal Oficial ETS",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Prática Oficial 2026+",
        "kind": "link",
        "url": "https://testready.ets.org",
        "how_to_use": "Resolver o desafio diário gratuito (Complete the Words, Build a Sentence ou Academic Discussion em 10 min).",
        "where_to_use": "Sexta e Sábado · Ritual de Inglês (Writing / Formato)",
    },
    {
        "slug": "ted-talks",
        "title": "TED Talks — Science & Tech",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Shadowing & Listening",
        "kind": "link",
        "url": "https://www.ted.com/talks",
        "how_to_use": "Assistir 5 min sem legenda PT, depois escolher um trecho de 2 min para fazer Shadowing frase por frase em voz alta.",
        "where_to_use": "Segunda · Ritual de Inglês (Listening + Shadowing)",
    },
    {
        "slug": "bbc-learning-english",
        "title": "BBC Learning English",
        "pillar": "idiomas",
        "category": "ingles",
        "subtheme": "Sintaxe & Gramática",
        "kind": "link",
        "url": "https://www.bbc.co.uk/learningenglish",
        "how_to_use": "Revisar 1 lição curta (6 Minute Grammar / Vocabulary) e montar 3 frases originais usando os conectivos vistos.",
        "where_to_use": "Quinta e Sexta · Ritual de Inglês (Sintaxe / Writing)",
    },
    # --- Japonês (7) ---
    {
        "slug": "tae-kim-pt",
        "title": "Guia de Gramática Japonesa — Tae Kim (PT-BR)",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Gramática do Zero",
        "kind": "link",
        "url": "https://guidetojapanese.org/portuguese/",
        "how_to_use": "Ler 1 subseção curta (partículas は/が/を ou forma masu), entender a lógica e copiar 3 frases de exemplo para o Anki.",
        "where_to_use": "Quarta e Sábado · Japonês (Gramática N5)",
    },
    {
        "slug": "tofugu-kana",
        "title": "Tofugu — Guia de Hiragana e Katakana",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Kana & Mnemônicos",
        "kind": "link",
        "url": "https://www.tofugu.com/japanese/learn-hiragana/",
        "how_to_use": "Estudar 1 coluna de mnemônicos por dia até abandonar romaji 100% em até 2 semanas.",
        "where_to_use": "Segunda e Terça · Japonês (Alicerce Kana)",
    },
    {
        "slug": "jisho-org",
        "title": "Jisho.org — Dicionário Japonês",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Dicionário & Kanji N5/N4",
        "kind": "link",
        "url": "https://jisho.org",
        "how_to_use": "Consultar leitura, significado e palavras reais com tag #jlpt-n5 ao revisar ou ler frases.",
        "where_to_use": "Todos os dias · Consulta rápida durante Anki e leitura",
    },
    {
        "slug": "nhk-portugues",
        "title": "NHK World — Japonês Fácil (Português)",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Áudio & Diálogos Básicos",
        "kind": "link",
        "url": "https://www.nhk.or.jp/lesson/pt/",
        "how_to_use": "Ouvir 1 lição curta (5 min) com áudio em japonês e explicação em português para treinar ouvido sem desgaste.",
        "where_to_use": "Sexta e Domingo · Japonês (Manutenção leve)",
    },
    {
        "slug": "nhk-news-easy",
        "title": "NHK News Web Easy",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Leitura Graduada",
        "kind": "link",
        "url": "https://www3.nhk.or.jp/news/easy/",
        "how_to_use": "Ler 1 parágrafo de notícia curta usando Yomitan; quando avançar para N5/N4, desligar o furigana para testar kanjis.",
        "where_to_use": "Sábado · Japonês (Leitura ativa pós-Kana)",
    },
    {
        "slug": "pdf-genki-1",
        "title": "[PDF] Genki I — Elementary Japanese",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Livro-Texto Base (Anexar PDF)",
        "kind": "placeholder",
        "url": "",
        "how_to_use": "Fazer 1 diálogo + 5 exercícios de fixação da lição atual sem perder tempo desenhando kanji em caderno.",
        "where_to_use": "Sábado · Japonês (Estudo estruturado)",
    },
    {
        "slug": "pdf-minna-marugoto",
        "title": "[PDF] Minna no Nihongo I / Marugoto A1 (Apoio PT-BR)",
        "pillar": "idiomas",
        "category": "japones",
        "subtheme": "Estruturas & Exercícios N5 (Anexar PDF)",
        "kind": "placeholder",
        "url": "",
        "how_to_use": "Usar as notas gramaticais em português para destravar partículas e resolver apenas os exercícios A/B do capítulo.",
        "where_to_use": "Quarta · Japonês (Revisão de partículas)",
    },
    # --- Estágio & Dados (5) ---
    {
        "slug": "sqlbolt",
        "title": "SQLBolt — Interactive SQL Lessons",
        "pillar": "estagio_dados",
        "category": "estagio_dados",
        "subtheme": "Prática de Queries SQL",
        "kind": "link",
        "url": "https://sqlbolt.com",
        "how_to_use": "Completar 2 lições interativas seguidas (JOINs, agregações, expressões) explicando em voz alta o que cada query retorna.",
        "where_to_use": "Segunda · Estágio / Dados (Bloco A)",
    },
    {
        "slug": "postgresql-docs",
        "title": "PostgreSQL Official Tutorial",
        "pillar": "estagio_dados",
        "category": "estagio_dados",
        "subtheme": "CTEs, Modelagem & EXPLAIN",
        "kind": "link",
        "url": "https://www.postgresql.org/docs/current/tutorial.html",
        "how_to_use": "Consultar sintaxe de WITH (CTEs), chaves estrangeiras, índices e EXPLAIN para aplicar direto no projeto de portfólio.",
        "where_to_use": "Quarta · Estágio / Dados (PostgreSQL & Modelagem)",
    },
    {
        "slug": "pandas-docs",
        "title": "Pandas Official — Getting Started",
        "pillar": "estagio_dados",
        "category": "estagio_dados",
        "subtheme": "ETL & Limpeza de Dados",
        "kind": "link",
        "url": "https://pandas.pydata.org/docs/getting_started/index.html",
        "how_to_use": "Usar como guia de consulta direta ao limpar CSV/JSON reais: tratar nulos, datas, groupby e merge sem decorar API.",
        "where_to_use": "Segunda e Quarta · Estágio / Dados (Python + Pandas)",
    },
    {
        "slug": "numpy-docs",
        "title": "NumPy Quickstart Documentation",
        "pillar": "estagio_dados",
        "category": "estagio_dados",
        "subtheme": "Vetorização & Arrays",
        "kind": "link",
        "url": "https://numpy.org/doc/stable/user/quickstart.html",
        "how_to_use": "Praticar slicing, broadcasting e operações vetorizadas para acelerar tanto pipelines de dados quanto simulações físicas.",
        "where_to_use": "Segunda e Quinta · Dados / Física Computacional",
    },
    {
        "slug": "kaggle-learn",
        "title": "Kaggle Learn — Pandas & SQL",
        "pillar": "estagio_dados",
        "category": "estagio_dados",
        "subtheme": "Exercícios de Entrevista",
        "kind": "link",
        "url": "https://www.kaggle.com/learn",
        "how_to_use": "Resolver 1 micro-módulo prático (30 min) e subir o notebook ou script limpo no seu GitHub.",
        "where_to_use": "Sexta · Estágio / Candidaturas & GitHub",
    },
    # --- Física Computacional & Pós-Grad (5) ---
    {
        "slug": "mit-ocw-801",
        "title": "MIT OCW 8.01SC — Classical Mechanics",
        "pillar": "pos_grad",
        "category": "fisica_pos",
        "subtheme": "Aulas & Listas (Física + Inglês)",
        "kind": "link",
        "url": "https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/",
        "how_to_use": "Assistir 1 bloco de conceito sem legenda em PT e resolver 3 problemas clássicos no papel como gabarito analítico.",
        "where_to_use": "Terça · Física Computacional (Teoria + Papel)",
    },
    {
        "slug": "scipy-integrate-docs",
        "title": "SciPy Docs — Integration & EDOs (solve_ivp)",
        "pillar": "pos_grad",
        "category": "fisica_pos",
        "subtheme": "Solvers Numéricos",
        "kind": "link",
        "url": "https://docs.scipy.org/doc/scipy/tutorial/integrate.html",
        "how_to_use": "Comparar seu integrador Euler/RK4 implementado na mão contra solve_ivp e plotar erro numérico vs. passo Δt.",
        "where_to_use": "Quinta · Física Computacional (Laboratório Python)",
    },
    {
        "slug": "pdf-halliday-vol1",
        "title": "[PDF] Halliday & Resnick (ou Moysés Vol. 1) — Mecânica",
        "pillar": "pos_grad",
        "category": "fisica_pos",
        "subtheme": "Livro-Texto Física (Anexar PDF)",
        "kind": "placeholder",
        "url": "",
        "how_to_use": "Ler a dedução da lei física e resolver de 5 a 8 exercícios do capítulo no papel antes de codar o simulador.",
        "where_to_use": "Terça · Física Computacional (Base teórica)",
    },
    {
        "slug": "pdf-newman-comp-phys",
        "title": "[PDF] Mark Newman — Computational Physics",
        "pillar": "pos_grad",
        "category": "fisica_pos",
        "subtheme": "Simulações & Métodos Numéricos (Anexar PDF)",
        "kind": "placeholder",
        "url": "",
        "how_to_use": "Implementar os algoritmos (Euler, RK4, Verlet, Monte Carlo) do capítulo em Python modular com teste de conservação de energia.",
        "where_to_use": "Quinta e Sábado · Física Computacional (Simulador GitHub)",
    },
    {
        "slug": "pdf-calculo-alglin",
        "title": "[PDF] Cálculo (Stewart/Guidorizzi) & Álgebra Linear",
        "pillar": "pos_grad",
        "category": "fisica_pos",
        "subtheme": "Matemática Just-in-Time (Anexar PDF)",
        "kind": "placeholder",
        "url": "",
        "how_to_use": "Estudar sob demanda apenas a derivada, integral, EDO ou matriz exigida pelo tópico atual de Física.",
        "where_to_use": "Terça e Sábado · Apoio matemático Pós-Grad",
    },
    # --- IFBA & Programação Competitiva (3) ---
    {
        "slug": "cses-problemset",
        "title": "CSES Problem Set",
        "pillar": "faculdade_ifba",
        "category": "ifba",
        "subtheme": "Treino de Algoritmos",
        "kind": "link",
        "url": "https://cses.fi/problemset/",
        "how_to_use": "Resolver 2 problemas em sequência (Introductory, Sorting/Searching ou Graphs); se travar por 25 min, ler a ideia e recodar do zero.",
        "where_to_use": "Terça e Sábado · Programação Competitiva / Clube CP",
    },
    {
        "slug": "neps-academy",
        "title": "Neps Academy",
        "pillar": "faculdade_ifba",
        "category": "ifba",
        "subtheme": "Trilhas Clube de CP IFBA",
        "kind": "link",
        "url": "https://neps.academy/br",
        "how_to_use": "Selecionar 2 problemas didáticos da trilha básica/intermediária para usar nos roteiros dos 6 encontros do Clube de CP.",
        "where_to_use": "Quinta · Clube de CP / IFBA",
    },
    {
        "slug": "cp-algorithms",
        "title": "CP-Algorithms (e-maxx)",
        "pillar": "faculdade_ifba",
        "category": "ifba",
        "subtheme": "Teoria de Grafos & DP",
        "kind": "link",
        "url": "https://cp-algorithms.com",
        "how_to_use": "Consultar a prova de complexidade e o padrão de implementação antes de resolver problemas médios de grafos ou busca binária.",
        "where_to_use": "Terça · Programação Competitiva",
    },
]

# Detailed Weekly Protocol (Mon=0 .. Sun=6) with execution_hint, concrete microsteps, and material slugs
WEEKLY_TEMPLATE: dict[int, list[dict]] = {
    0: [  # Segunda
        {
            "title": "Ritual de Inglês — Listening + Shadowing + Anki",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "15m de vídeo técnico no TED/MIT sem legenda PT + 10m de Shadowing frase a frase + 5m de Anki.",
            "default_microsteps": [
                "Abrir TED Talks e assistir 5 min sem legenda PT (10m)",
                "Escolher trecho de 2 min e repetir frase a frase em voz alta (10m)",
                "Revisar cards pendentes + até 10 novos no Anki (10m)",
            ],
            "material_slugs": ["ted-talks", "mit-ocw-801"],
        },
        {
            "title": "Estágio / Dados — SQL, Python e Pandas",
            "pillar": "estagio_dados",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 90,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "40m fechando CTEs/CASE WHEN no SQLBolt + 50m praticando DataFrame/limpeza de nulos com Pandas Docs.",
            "default_microsteps": [
                "Resolver 2 lições de SQL (CTEs / CASE WHEN / JOIN) no SQLBolt (35m)",
                "Abrir script Pandas e tratar CSV com nulos/tipos usando Pandas Docs (40m)",
                "Commitar exercício no GitHub com resumo curto (15m)",
            ],
            "material_slugs": ["sqlbolt", "pandas-docs", "numpy-docs"],
        },
        {
            "title": "IFBA / CR — Disciplinas pesadas e carga horária",
            "pillar": "faculdade_ifba",
            "block_group": "Bloco B — Faculdade / Ciência",
            "estimated_minutes": 75,
            "energy_level": "medium",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Zerar a lista ou resumo da disciplina mais pesada da semana para manter CR >= 8,0 sem acumular.",
            "default_microsteps": [
                "Revisar anotações da última aula do IFBA (20m)",
                "Resolver exercícios/entregas da semana sem consulta passiva (45m)",
                "Anotar dúvidas pontuais para tirar na próxima aula (10m)",
            ],
            "material_slugs": ["pdf-calculo-alglin"],
        },
        {
            "title": "Japonês (Modo Hobby) — Kana + Anki 7/7",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Fazer revisões do Anki (máx. 10 novos) + 1 coluna de Hiragana/Katakana no Tofugu com consulta no Jisho.",
            "default_microsteps": [
                "Limpar fila de revisões no Anki (8m)",
                "Praticar 1 grupo de Kana no Tofugu sem romaji (7m)",
            ],
            "material_slugs": ["tofugu-kana", "jisho-org"],
        },
        {
            "title": "Musculação + Cardio",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 60,
            "energy_level": "medium",
            "is_essential": 1,
            "is_deep_study": 0,
            "execution_hint": "Treino de força focado (45m) + 15m de cardio moderado para regulação de foco e dopamina.",
            "default_microsteps": [
                "Aquecimento + série principal de musculação (45m)",
                "15 min de cardio contínuo + 1L de água pós-treino (15m)",
            ],
            "material_slugs": [],
        },
    ],
    1: [  # Terça
        {
            "title": "Ritual de Inglês — Reading técnico + C-Test",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Ler 3 parágrafos no Quanta Magazine ou ScienceDaily (Modo Leitura) + anotar 5 palavras/morfologia no Anki.",
            "default_microsteps": [
                "Abrir Quanta Magazine / ScienceDaily no Modo Leitura e ler 3 parágrafos (18m)",
                "Caçar sujeito/verbo principal + jogar 5 palavras no Anki (12m)",
            ],
            "material_slugs": ["quanta-magazine", "sciencedaily"],
        },
        {
            "title": "Programação Competitiva — Problemas e algoritmos",
            "pillar": "faculdade_ifba",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 90,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Resolver 2 problemas no CSES Problem Set; consultar CP-Algorithms apenas após 25 min tentando no papel.",
            "default_microsteps": [
                "Ler e modelar problema #1 no papel antes de codar (20m)",
                "Implementar e submeter problema #1 no CSES (25m)",
                "Atacar problema #2 ou revisar teoria no CP-Algorithms (45m)",
            ],
            "material_slugs": ["cses-problemset", "cp-algorithms"],
        },
        {
            "title": "Física Computacional — Teoria + exercícios no papel",
            "pillar": "pos_grad",
            "block_group": "Bloco B — Faculdade / Ciência",
            "estimated_minutes": 75,
            "energy_level": "high",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Assistir 1 bloco do MIT OCW 8.01 ou ler 1 seção do Halliday (PDF) e resolver 5 problemas no papel como gabarito.",
            "default_microsteps": [
                "Estudar conceito no MIT OCW 8.01 ou PDF do Halliday (30m)",
                "Resolver 5 problemas analíticos no papel com unidades SI (35m)",
                "Anotar a equação diferencial pronta para simular na Quinta (10m)",
            ],
            "material_slugs": ["mit-ocw-801", "pdf-halliday-vol1", "pdf-calculo-alglin"],
        },
        {
            "title": "Japonês (Modo Hobby) — Kana + Anki 7/7",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Revisão rápida no Anki + reconhecimento de Katakana no guia do Tofugu.",
            "default_microsteps": [
                "Zerar revisões do Anki (8m)",
                "Treinar reconhecimento de Katakana no Tofugu (7m)",
            ],
            "material_slugs": ["tofugu-kana", "jisho-org"],
        },
        {
            "title": "Cardio + Mobilidade",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 0,
            "execution_hint": "20 min de cardio leve (caminhada rápida/corrida/bike) + 10 min de mobilidade.",
            "default_microsteps": [
                "20 min de cardio contínuo (20m)",
                "10 min de alongamento/mobilidade (10m)",
            ],
            "material_slugs": [],
        },
    ],
    2: [  # Quarta
        {
            "title": "Ritual de Inglês — Speaking espontâneo (áudios 45s)",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Ler 1 notícia curta no Phys.org (10m) e gravar 3 áudios de 45s sem roteiro usando P.R.E.P. + corrigir 2 erros.",
            "default_microsteps": [
                "Ler notícia curta de ciência/tech no Phys.org (10m)",
                "Gravar 3 respostas espontâneas de 45s sem rascunho (12m)",
                "Reouvir e corrigir apenas 2 erros gramaticais/pronúncia (8m)",
            ],
            "material_slugs": ["phys-org", "det-practice"],
        },
        {
            "title": "Estágio / Dados — PostgreSQL, APIs e Projeto Portfólio",
            "pillar": "estagio_dados",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 90,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Consultar PostgreSQL Tutorial / Pandas Docs para avançar 1 módulo real do seu Pipeline de Dados Públicos no GitHub.",
            "default_microsteps": [
                "Revisar modelo de tabelas/CTEs no PostgreSQL Docs (25m)",
                "Codar etapa de extração/transformação com Pandas (50m)",
                "Testar execução limpa e atualizar README/commit (15m)",
            ],
            "material_slugs": ["postgresql-docs", "pandas-docs"],
        },
        {
            "title": "IFBA / CR — Trabalhos que viram portfólio GitHub",
            "pillar": "faculdade_ifba",
            "block_group": "Bloco B — Faculdade / Ciência",
            "estimated_minutes": 75,
            "energy_level": "medium",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Pegar um trabalho prático de disciplina do IFBA e estruturar em repositório limpo com README + testes.",
            "default_microsteps": [
                "Organizar estrutura de pastas e código do trabalho do IFBA (45m)",
                "Escrever README explicando problema e execução (30m)",
            ],
            "material_slugs": ["neps-academy"],
        },
        {
            "title": "Japonês (Modo Hobby) — Partículas no Tae Kim + Anki",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Ler 1 bloco curto de partículas no Guia do Tae Kim (PT-BR) + fazer revisões do Anki.",
            "default_microsteps": [
                "Ler 1 subseção no Tae Kim (PT-BR) e testar 2 palavras no Jisho (8m)",
                "Completar revisões diárias do Anki (7m)",
            ],
            "material_slugs": ["tae-kim-pt", "jisho-org", "pdf-minna-marugoto"],
        },
        {
            "title": "Musculação",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 60,
            "energy_level": "medium",
            "is_essential": 1,
            "is_deep_study": 0,
            "execution_hint": "Sessão completa de musculação mantendo progressão de carga e descanso ativo.",
            "default_microsteps": [
                "Treino principal de musculação (50m)",
                "Hidratação + alongamento final (10m)",
            ],
            "material_slugs": [],
        },
    ],
    3: [  # Quinta
        {
            "title": "Ritual de Inglês — Reading acadêmico + Sintaxe",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Ler 1 abstract no arXiv (physics.comp-ph) ou 3 parágrafos no Quanta Magazine + 1 lição curta no BBC Learning English.",
            "default_microsteps": [
                "Ler 1 abstract no arXiv marcando method e main result (15m)",
                "Revisar 1 ponto de sintaxe/conectivo no BBC Learning English (15m)",
            ],
            "material_slugs": ["arxiv-comp-ph", "quanta-magazine", "bbc-learning-english"],
        },
        {
            "title": "Física Computacional — Laboratório e simulação em Python",
            "pillar": "pos_grad",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 90,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Traduzir a equação da Terça para Python (Euler/RK4/Verlet) usando NumPy + SciPy Docs e validar contra o caso analítico.",
            "default_microsteps": [
                "Implementar integrador numérico no script Python (40m)",
                "Plotar comparação numérica vs. analítica e variação de energia (35m)",
                "Consultar Mark Newman / SciPy Docs e commitar código (15m)",
            ],
            "material_slugs": ["scipy-integrate-docs", "pdf-newman-comp-phys", "numpy-docs"],
        },
        {
            "title": "Clube de CP / Palestras / IC — Planejamento e ação",
            "pillar": "pos_grad",
            "block_group": "Bloco B — Faculdade / Ciência",
            "estimated_minutes": 75,
            "energy_level": "medium",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Avançar 1 passo concreto de extensão/pesquisa: montar encontro do Clube usando Neps Academy ou contatar orientador de IC.",
            "default_microsteps": [
                "Separar 2 problemas didáticos no Neps/CSES para o Clube de CP (35m)",
                "Redigir/enviar e-mail ou avançar rascunho de IC/Palestra (40m)",
            ],
            "material_slugs": ["neps-academy", "cses-problemset"],
        },
        {
            "title": "Japonês (Modo Hobby) — Anki + Dicionário",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Fazer Anki diário sem acumular fila; consultar leitura/contexto no Jisho.org.",
            "default_microsteps": [
                "Revisões do Anki + até 10 cards novos (15m)",
            ],
            "material_slugs": ["jisho-org"],
        },
        {
            "title": "Cardio leve",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 0,
            "execution_hint": "30 min de cardio contínuo sem celular para oxigenar e desligar do código.",
            "default_microsteps": [
                "30 min de caminhada rápida, corrida leve ou bike (30m)",
            ],
            "material_slugs": [],
        },
    ],
    4: [  # Sexta
        {
            "title": "Ritual de Inglês — Writing 150 palavras + Resumo",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Praticar 10m cronometrados de Academic Discussion no TOEFL TestReady + resumir 1 notícia do ScienceDaily em 4 frases.",
            "default_microsteps": [
                "Escrever resposta de 130–150 palavras em 10 min no TestReady/bloco (15m)",
                "Revisar artigos (a/the), preposições e resumir notícia do ScienceDaily (15m)",
            ],
            "material_slugs": ["toefl-testready", "sciencedaily", "bbc-learning-english"],
        },
        {
            "title": "Estágio / Candidaturas — GitHub + aplicar em vagas",
            "pillar": "estagio_dados",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 90,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Resolver 1 módulo no Kaggle Learn, polir README no GitHub e disparar 3 a 5 candidaturas qualificadas.",
            "default_microsteps": [
                "Completar 1 exercício de SQL/Pandas no Kaggle Learn (35m)",
                "Polir CV/GitHub e enviar 3–5 candidaturas de estágio em Dados (55m)",
            ],
            "material_slugs": ["kaggle-learn", "sqlbolt"],
        },
        {
            "title": "Revisão IFBA — Fechar pendências da semana",
            "pillar": "faculdade_ifba",
            "block_group": "Bloco B — Faculdade / Ciência",
            "estimated_minutes": 75,
            "energy_level": "medium",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Varrer o SUAP/AVA, liquidar prazos de entrega e deixar o fim de semana 100% sem matéria acumulada.",
            "default_microsteps": [
                "Conferir entregas e notas no SUAP/AVA (15m)",
                "Fechar pendências restantes da semana (60m)",
            ],
            "material_slugs": [],
        },
        {
            "title": "Japonês (Modo Hobby) — Áudio NHK Português + Anki",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Ouvir 1 lição curta no NHK World (Japonês Fácil em Português) + completar Anki do dia.",
            "default_microsteps": [
                "Ouvir 1 lição no NHK World Português (8m)",
                "Fazer revisões diárias no Anki (7m)",
            ],
            "material_slugs": ["nhk-portugues", "jisho-org"],
        },
        {
            "title": "Musculação + Mobilidade",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 60,
            "energy_level": "medium",
            "is_essential": 1,
            "is_deep_study": 0,
            "execution_hint": "Fechar a 4ª sessão semanal de força + 10 min de mobilidade.",
            "default_microsteps": [
                "Treino de musculação (50m)",
                "10 min de mobilidade/alongamento (10m)",
            ],
            "material_slugs": [],
        },
    ],
    5: [  # Sábado
        {
            "title": "Ritual de Inglês — Prática leve DET / TestReady",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 30,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Fazer 1 prática adaptativa gratuita no Duolingo English Test Practice ou TOEFL TestReady para medir evolução.",
            "default_microsteps": [
                "Rodar bloco de prática gratuita no DET Practice / TestReady (25m)",
                "Anotar 1 ponto fraco para focar na próxima semana (5m)",
            ],
            "material_slugs": ["det-practice", "toefl-testready"],
        },
        {
            "title": "Bloco Livre de Construção — IC, Simulação Física ou Contest CP",
            "pillar": "pos_grad",
            "block_group": "Bloco A — Motor Principal",
            "estimated_minutes": 120,
            "energy_level": "high",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Bloco profundo sem pressa: polir simulador do Mark Newman no GitHub, rodar gráficos de convergência ou fazer contest no CSES.",
            "default_microsteps": [
                "Definir 1 entrega fechada para estas 2 horas (10m)",
                "Construir/refatorar simulação ou resolver contest (90m)",
                "Documentar resultado no README e commitar (20m)",
            ],
            "material_slugs": ["pdf-newman-comp-phys", "scipy-integrate-docs", "cses-problemset"],
        },
        {
            "title": "Japonês (Modo Hobby) — Leitura / Gramática leve",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 0,
            "is_deep_study": 1,
            "execution_hint": "Anki + 1 texto curto no NHK News Easy ou revisão leve no Tae Kim / Genki I.",
            "default_microsteps": [
                "Revisões do Anki (8m)",
                "Ler 1 notícia curta no NHK Easy ou 1 diálogo no Genki I (7m)",
            ],
            "material_slugs": ["nhk-news-easy", "tae-kim-pt", "pdf-genki-1"],
        },
        {
            "title": "Musculação / Cardio",
            "pillar": "saude_treino",
            "block_group": "Saúde & Treino",
            "estimated_minutes": 50,
            "energy_level": "medium",
            "is_essential": 0,
            "is_deep_study": 0,
            "execution_hint": "Treino leve de fim de semana para fechar a meta de 4x musculação / 3x cardio.",
            "default_microsteps": [
                "Completar treino ou cardio pendente da semana (50m)",
            ],
            "material_slugs": [],
        },
    ],
    6: [  # Domingo
        {
            "title": "Japonês (Manutenção 7/7) — Só revisões Anki",
            "pillar": "idiomas",
            "block_group": "Ritual Fixo",
            "estimated_minutes": 15,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Regra anti-avalanche: zerar apenas a fila de revisões (sem cards novos pesados se estiver cansado) + opcional 1 áudio NHK PT.",
            "default_microsteps": [
                "Limpar revisões do Anki para não acumular na segunda (15m)",
            ],
            "material_slugs": ["nhk-portugues", "jisho-org"],
        },
        {
            "title": "Planejamento Semanal — 3 prioridades + Triar inbox.md",
            "pillar": "pos_grad",
            "block_group": "Revisão Semanal",
            "estimated_minutes": 20,
            "energy_level": "low",
            "is_essential": 1,
            "is_deep_study": 1,
            "execution_hint": "Abrir aba Métricas e Roadmaps .md (inbox.md), escolher apenas 3 prioridades reais da semana e descansar sem culpa.",
            "default_microsteps": [
                "Triar itens soltos de Todo Dia/inbox.md (10m)",
                "Definir Top 3 Prioridades da semana na aba Métricas (10m)",
            ],
            "material_slugs": [],
        },
    ],
}


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Create a configured SQLite connection with row_factory and WAL mode."""
    target = db_path or get_db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Context manager handling commit/close cleanly."""
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _seed_materials(conn: sqlite3.Connection) -> None:
    """Insert curated free study materials & PDF placeholders idempotently by slug."""
    now = datetime.now().isoformat(timespec="seconds")
    for item in SEED_MATERIALS:
        conn.execute(
            """
            INSERT OR IGNORE INTO study_materials (
                slug, title, pillar, category, subtheme, kind, url,
                how_to_use, where_to_use, last_page, quick_note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '', ?, ?)
            """,
            (
                item["slug"],
                item["title"],
                item["pillar"],
                item["category"],
                item["subtheme"],
                item["kind"],
                item["url"],
                item["how_to_use"],
                item["where_to_use"],
                now,
                now,
            ),
        )


def _link_materials_by_slug(conn: sqlite3.Connection, block_id: int, slugs: list[str]) -> None:
    """Attach study_materials rows to a daily_block by slug."""
    if not slugs:
        return
    placeholders = ",".join("?" for _ in slugs)
    rows = conn.execute(
        f"SELECT id, slug FROM study_materials WHERE slug IN ({placeholders})",
        tuple(slugs),
    ).fetchall()
    id_by_slug = {r["slug"]: int(r["id"]) for r in rows}
    for pos, slug in enumerate(slugs):
        mat_id = id_by_slug.get(slug)
        if mat_id is not None:
            conn.execute(
                "INSERT OR IGNORE INTO block_materials (block_id, material_id, position) VALUES (?, ?, ?)",
                (block_id, mat_id, pos),
            )


def _enrich_existing_blocks(conn: sqlite3.Connection) -> None:
    """Backfill execution_hint, microsteps, and material links onto existing template blocks."""
    rows = conn.execute(
        "SELECT id, date, pillar, block_group, execution_hint FROM daily_blocks WHERE execution_hint = ''"
    ).fetchall()
    if not rows:
        return

    for row in rows:
        try:
            d = date.fromisoformat(row["date"])
        except ValueError:
            continue
        template_items = WEEKLY_TEMPLATE.get(d.weekday(), [])
        match = next(
            (
                item
                for item in template_items
                if item["pillar"] == row["pillar"] and item["block_group"] == row["block_group"]
            ),
            None,
        )
        if not match:
            continue

        hint = match.get("execution_hint", "")
        if hint:
            conn.execute(
                "UPDATE daily_blocks SET execution_hint = ? WHERE id = ?",
                (hint, row["id"]),
            )

        _link_materials_by_slug(conn, row["id"], match.get("material_slugs", []))

        existing_steps = conn.execute(
            "SELECT COUNT(*) FROM block_microsteps WHERE block_id = ?",
            (row["id"],),
        ).fetchone()[0]
        if existing_steps == 0:
            for pos, step_title in enumerate(match.get("default_microsteps", [])):
                conn.execute(
                    "INSERT INTO block_microsteps (block_id, title, done, position) VALUES (?, ?, 0, ?)",
                    (row["id"], step_title, pos),
                )


def init_db(db_path: Path | None = None) -> None:
    """Create schema tables, run idempotent migrations, and seed initial data."""
    with db_session(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS app_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                operation_mode TEXT NOT NULL DEFAULT 'normal',
                daily_deep_limit_minutes INTEGER NOT NULL DEFAULT 210,
                pomodoro_work_minutes INTEGER NOT NULL DEFAULT 25,
                pomodoro_break_minutes INTEGER NOT NULL DEFAULT 5
            );

            CREATE TABLE IF NOT EXISTS daily_blocks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                title TEXT NOT NULL,
                pillar TEXT NOT NULL,
                block_group TEXT NOT NULL DEFAULT 'Foco Profundo',
                estimated_minutes INTEGER NOT NULL DEFAULT 30,
                energy_level TEXT NOT NULL DEFAULT 'medium',
                is_essential INTEGER NOT NULL DEFAULT 0,
                is_deep_study INTEGER NOT NULL DEFAULT 1,
                execution_hint TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'todo',
                position INTEGER NOT NULL DEFAULT 0,
                md_file_path TEXT,
                md_line_number INTEGER,
                md_task_text TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_daily_blocks_date ON daily_blocks(date);
            CREATE INDEX IF NOT EXISTS idx_daily_blocks_status ON daily_blocks(status);

            CREATE TABLE IF NOT EXISTS block_microsteps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                block_id INTEGER NOT NULL REFERENCES daily_blocks(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                done INTEGER NOT NULL DEFAULT 0,
                position INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS study_materials (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE,
                title TEXT NOT NULL,
                pillar TEXT NOT NULL,
                category TEXT NOT NULL,
                subtheme TEXT NOT NULL DEFAULT '',
                kind TEXT NOT NULL DEFAULT 'link',
                url TEXT DEFAULT '',
                file_name TEXT,
                original_name TEXT,
                how_to_use TEXT NOT NULL DEFAULT '',
                where_to_use TEXT NOT NULL DEFAULT '',
                last_page INTEGER NOT NULL DEFAULT 1,
                quick_note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_study_materials_category ON study_materials(category);

            CREATE TABLE IF NOT EXISTS block_materials (
                block_id INTEGER NOT NULL REFERENCES daily_blocks(id) ON DELETE CASCADE,
                material_id INTEGER NOT NULL REFERENCES study_materials(id) ON DELETE CASCADE,
                position INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (block_id, material_id)
            );

            CREATE TABLE IF NOT EXISTS daily_habits (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                pillar TEXT NOT NULL,
                estimated_minutes INTEGER NOT NULL DEFAULT 15,
                active INTEGER NOT NULL DEFAULT 1,
                position INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS habit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                habit_id INTEGER NOT NULL REFERENCES daily_habits(id) ON DELETE CASCADE,
                date TEXT NOT NULL,
                done INTEGER NOT NULL DEFAULT 1,
                UNIQUE(habit_id, date)
            );

            CREATE TABLE IF NOT EXISTS focus_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                block_id INTEGER REFERENCES daily_blocks(id) ON DELETE SET NULL,
                date TEXT NOT NULL,
                pillar TEXT NOT NULL,
                planned_minutes INTEGER NOT NULL DEFAULT 25,
                actual_minutes INTEGER NOT NULL,
                mode TEXT NOT NULL DEFAULT 'pomodoro',
                notes TEXT NOT NULL DEFAULT '',
                ended_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_focus_sessions_date ON focus_sessions(date);

            CREATE TABLE IF NOT EXISTS daily_reviews (
                date TEXT PRIMARY KEY,
                total_blocks INTEGER NOT NULL,
                completed_blocks INTEGER NOT NULL,
                completion_rate REAL NOT NULL,
                planned_minutes INTEGER NOT NULL,
                focused_minutes INTEGER NOT NULL,
                worked_well TEXT NOT NULL DEFAULT '',
                blocked_by TEXT NOT NULL DEFAULT '',
                energy_rating INTEGER NOT NULL DEFAULT 3,
                closed_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS weekly_reviews (
                week_start TEXT PRIMARY KEY,
                priorities_json TEXT NOT NULL DEFAULT '[]',
                notes TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS grad_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                current_cr REAL NOT NULL DEFAULT 7.93,
                target_cr REAL NOT NULL DEFAULT 8.0,
                reserve_brl REAL NOT NULL DEFAULT 0.0,
                target_reserve_brl REAL NOT NULL DEFAULT 5000.0,
                current_det_score INTEGER,
                target_det_score INTEGER NOT NULL DEFAULT 130,
                current_toefl_band REAL,
                target_toefl_band REAL NOT NULL DEFAULT 5.0,
                selected_track TEXT NOT NULL DEFAULT 'em_definicao',
                second_language TEXT NOT NULL DEFAULT 'checkpoint_jun_2027',
                ic_status TEXT NOT NULL DEFAULT 'prospeccao',
                cp_club_status TEXT NOT NULL DEFAULT 'planejamento',
                lectures_count INTEGER NOT NULL DEFAULT 0,
                scientific_projects_count INTEGER NOT NULL DEFAULT 0,
                recommendation_letters_count INTEGER NOT NULL DEFAULT 0,
                graduation_target TEXT NOT NULL DEFAULT '2028-12'
            );

            CREATE TABLE IF NOT EXISTS grad_milestones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                horizon TEXT NOT NULL,
                quarter TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                due_date TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                notes TEXT NOT NULL DEFAULT '',
                position INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS grad_scholarships (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                priority INTEGER NOT NULL,
                name TEXT NOT NULL,
                country TEXT NOT NULL,
                funding_summary TEXT NOT NULL,
                critical_requirement TEXT NOT NULL,
                target_tracks TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'observando',
                notes TEXT NOT NULL DEFAULT ''
            );
            """
        )

        # Idempotent migration for existing daily_blocks table
        cols = {
            r["name"] for r in conn.execute("PRAGMA table_info(daily_blocks)").fetchall()
        }
        if "execution_hint" not in cols:
            conn.execute(
                "ALTER TABLE daily_blocks ADD COLUMN execution_hint TEXT NOT NULL DEFAULT ''"
            )

        # Seed settings
        conn.execute(
            """
            INSERT OR IGNORE INTO app_settings (id, operation_mode, daily_deep_limit_minutes, pomodoro_work_minutes, pomodoro_break_minutes)
            VALUES (1, 'normal', 210, 25, 5)
            """
        )

        # Seed habits
        habit_count = conn.execute("SELECT COUNT(*) FROM daily_habits").fetchone()[0]
        if habit_count == 0:
            habits = [
                ("Ritual Inglês (30m)", "idiomas", 30, 0),
                ("Anki Japonês Hobby (15m)", "idiomas", 15, 1),
                ("Treino / Cardio", "saude_treino", 45, 2),
                ("Hidratação 2,5L", "saude_treino", 5, 3),
            ]
            conn.executemany(
                "INSERT INTO daily_habits (title, pillar, estimated_minutes, active, position) VALUES (?, ?, ?, 1, ?)",
                habits,
            )

        # Seed grad_profile
        conn.execute("INSERT OR IGNORE INTO grad_profile (id) VALUES (1)")

        # Seed grad_milestones
        ms_count = conn.execute("SELECT COUNT(*) FROM grad_milestones").fetchone()[0]
        if ms_count == 0:
            milestones = [
                ("curto", "2026 Q4", "Decisão Blip & Raio-X SUAP", "estagio_dados", "2026-11-30", "in_progress", "Conferir elegibilidade no SUAP antes do prazo de 30/11.", 0),
                ("curto", "2026 Q4", "1º Contato de IC (PIBIC/PIVIC) & Rascunho Clube CP", "faculdade_ifba", "2026-12-15", "pending", "E-mail para pesquisa.fsa@ifba.edu.br + convidar professor tutor.", 1),
                ("curto", "2027 Q1", "Base Estágio (SQL + Python/Pandas + Projeto 1 GitHub)", "estagio_dados", "2027-02-28", "pending", "Publicar pipeline ou análise científica documentada + iniciar 3-5 vagas/sem.", 2),
                ("curto", "2027 Q1", "Física Nível 0 + 1º Simulado Gratuito DET", "pos_grad", "2027-02-28", "pending", "Projeto 0 Lançamento Oblíquo com arrasto quadrático + baseline inglês.", 3),
                ("medio", "2027 Q2", "Semestre de Ouro: Clube CP Ativo + 1ª Palestra + CR ≥ 8,0", "faculdade_ifba", "2027-05-31", "pending", "Oficializar extensão + minicurso no IFBA + formalizar IC.", 4),
                ("medio", "2027 Q2", "Checkpoint Estratégico dos 6 Meses", "pos_grad", "2027-06-30", "pending", "Definir Trilha (A/B/C), Top 4 Bolsas e decisão da 2ª língua.", 5),
                ("medio", "2027 Q3-Q4", "Fundo de Liberdade (R$ 3k–5k) + Física Nível 2 + TCC alinhado à IC", "pos_grad", "2027-12-20", "pending", "Estágio rodando, reserva financeira, 2º simulador e evento científico.", 6),
                ("longo", "2028 Q1-Q2", "Oportunidades-Ponte (ELAP/CNPEM/CERN) + Simulados Proficiência", "pos_grad", "2028-06-30", "pending", "Bater meta DET 125–135+ ou TOEFL Band 4.5–5.5 antes de pagar prova.", 7),
                ("longo", "2028 Q3-Q4", "Pacote Final + Disparo de 3 a 5 Bolsas Integrais + Formatura", "pos_grad", "2028-12-15", "pending", "CV acadêmico, SoP, Research Proposal, 3 cartas e envio coordenado.", 8),
            ]
            conn.executemany(
                """
                INSERT INTO grad_milestones (horizon, quarter, title, category, due_date, status, notes, position)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                milestones,
            )

        # Seed grad_scholarships
        sch_count = conn.execute("SELECT COUNT(*) FROM grad_scholarships").fetchone()[0]
        if sch_count == 0:
            scholarships = [
                (1, "KAUST Fellowship", "Arábia Saudita", "Mensalidade + moradia + seguro + US$ 20.000/ano", "Base matemática forte, IC/projetos, inglês acadêmico (TOEFL/IELTS) e histórico sólido", "Trilha A (AMCS), Trilha B (CS/Data)", "observando", "Excelente aderência a Computação Científica, CFD e SciML."),
                (2, "MEXT Research", "Japão", "Mensalidade + passagem + ≈ ¥144.000/mês", "Projeto de pesquisa aderente a SI, IC/TCC forte e cartas de recomendação", "Trilha A, Trilha B, Trilha C", "observando", "Via Universidade ou Embaixada; japonês N5/N4 soma pontos."),
                (3, "Erasmus Mundus", "Europa (2–3 países)", "Taxas + bolsa mensal de subsistência e mobilidade", "Histórico forte, liderança (Clube CP + palestras) e inglês C1/B2", "Trilha A (HPC), Trilha B (Big Data/AI), Trilha C", "observando", "Destaque para EUMaster4HPC e consórcios de Computational Science."),
                (4, "GKS Graduate", "Coreia do Sul", "Mensalidade + passagens + curso coreano + bolsa mensal", "CR do IFBA ≥ 8,0 (atual 7,93 — meta alcançável!)", "Trilha B (Data Science/AI), Trilha C", "observando", "TOPIK básico dá vantagem competitiva se ativada em Jun/2027."),
                (5, "Canadá (MSc Thesis / ELAP)", "Canadá", "RA/TA paga taxas + salário (ELAP: CAD$ 8.600 no meio do curso)", "Experiência real de pesquisa (IC) e contato prévio com orientador", "Trilha A, Trilha B, Trilha C", "observando", "Verificar convênio ARINTER/IFBA para ELAP durante a graduação."),
                (6, "DAAD STEM / Alemanha", "Alemanha", "Universidades públicas gratuitas + bolsa mensal DAAD", "Conferir créditos exatos de Matemática e Física exigidos", "Trilha A (FU Berlin), Trilha C (TUM/TU Berlin)", "observando", "Atenção aos requisitos de créditos em Matemática/Física."),
            ]
            conn.executemany(
                """
                INSERT INTO grad_scholarships (priority, name, country, funding_summary, critical_requirement, target_tracks, status, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                scholarships,
            )

        # Seed curated study materials and enrich any existing daily_blocks
        _seed_materials(conn)
        _enrich_existing_blocks(conn)


def seed_day_blocks(conn: sqlite3.Connection, target_date_str: str, overwrite: bool = False) -> int:
    """Populate a single day from WEEKLY_TEMPLATE (with microsteps + materials). Returns inserted count."""
    d = date.fromisoformat(target_date_str)
    existing = conn.execute("SELECT COUNT(*) FROM daily_blocks WHERE date = ?", (target_date_str,)).fetchone()[0]
    if existing > 0 and not overwrite:
        return 0
    if existing > 0 and overwrite:
        conn.execute("DELETE FROM daily_blocks WHERE date = ?", (target_date_str,))

    template_items = WEEKLY_TEMPLATE.get(d.weekday(), [])
    now = datetime.now().isoformat(timespec="seconds")
    for pos, item in enumerate(template_items):
        cur = conn.execute(
            """
            INSERT INTO daily_blocks (
                date, title, pillar, block_group, estimated_minutes, energy_level,
                is_essential, is_deep_study, execution_hint, status, position, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?)
            """,
            (
                target_date_str,
                item["title"],
                item["pillar"],
                item["block_group"],
                item["estimated_minutes"],
                item["energy_level"],
                item["is_essential"],
                item["is_deep_study"],
                item.get("execution_hint", ""),
                pos,
                now,
                now,
            ),
        )
        block_id = cur.lastrowid
        for step_pos, step_title in enumerate(item.get("default_microsteps", [])):
            conn.execute(
                "INSERT INTO block_microsteps (block_id, title, done, position) VALUES (?, ?, 0, ?)",
                (block_id, step_title, step_pos),
            )
        _link_materials_by_slug(conn, block_id, item.get("material_slugs", []))
    return len(template_items)


def seed_week_blocks(conn: sqlite3.Connection, ref_date_str: str, overwrite: bool = False) -> int:
    """Populate Monday-Sunday week containing ref_date_str."""
    ref = date.fromisoformat(ref_date_str)
    monday = ref - timedelta(days=ref.weekday())
    total_inserted = 0
    for offset in range(7):
        day_str = (monday + timedelta(days=offset)).isoformat()
        total_inserted += seed_day_blocks(conn, day_str, overwrite=overwrite)
    return total_inserted


def ensure_initial_week_seeded(conn: sqlite3.Connection, today_str: str) -> None:
    """Seed current week on very first launch when daily_blocks is completely empty."""
    total_any = conn.execute("SELECT COUNT(*) FROM daily_blocks").fetchone()[0]
    if total_any == 0:
        seed_week_blocks(conn, today_str, overwrite=False)
