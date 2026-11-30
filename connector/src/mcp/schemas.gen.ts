// このファイルは npm --prefix connector run gen-schemas（scripts/gen-schemas.mjs）が src/mcp/schemas.ts から作る。手で直さない。
// zod の定義を JSON Schema（{ io: 'input' }）にしたもの。Workers の中で zod から作り直さないように、作った結果を置いておく。

export type ToolName =
  | 'topic_status'
  | 'topic_get_guide'
  | 'topic_list_candidates'
  | 'topic_read_article'
  | 'topic_list_recent'
  | 'topic_lookup_terms'
  | 'topic_find_words'
  | 'topic_list_drafts'
  | 'topic_get_draft'
  | 'topic_begin_run'
  | 'topic_save_draft'
  | 'topic_check_draft'
  | 'topic_add_words'
  | 'topic_add_edition'
  | 'topic_add_edition_fail'
  | 'topic_add_correction'

export const TOOL_SCHEMAS: Record<ToolName, Record<string, unknown>> = {
  "topic_status": {
    "type": "object",
    "properties": {
      "runId": {
        "description": "版の回・試しの回の id（渡すと、その回の候補集めが終わったかと信号・発表の数。試しの回は probe の表も）",
        "type": "string",
        "minLength": 1,
        "maxLength": 60
      }
    }
  },
  "topic_get_guide": {
    "type": "object",
    "properties": {
      "role": {
        "type": "string",
        "enum": [
          "select",
          "write",
          "verify",
          "correct"
        ],
        "description": "係（select 選ぶ・write 書く・verify 照合・correct 訂正）"
      }
    },
    "required": [
      "role"
    ]
  },
  "topic_list_candidates": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "section": {
        "description": "見る段（signals 急上昇の語・notices 府省と Global Voices の発表・deepen 掘り下げの候補）",
        "type": "string",
        "enum": [
          "signals",
          "notices",
          "deepen"
        ]
      },
      "cursor": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40,
        "description": "前の答えの最後にある「続きがあります（cursor: …）」の値をそのまま渡す"
      }
    },
    "required": [
      "runId"
    ]
  },
  "topic_read_article": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "ref": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000,
        "description": "読む資料（候補の c0012 か、許した出どころの https:// の URL。前の版の出典など）"
      },
      "maxChars": {
        "default": 6000,
        "description": "1回に返す本文の字数（1,500〜6,000。既定 6,000）",
        "type": "integer",
        "minimum": 1500,
        "maximum": 6000
      },
      "cursor": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40,
        "description": "前の答えの最後にある「続きがあります（cursor: …）」の値をそのまま渡す"
      }
    },
    "required": [
      "runId",
      "ref"
    ]
  },
  "topic_list_recent": {
    "type": "object",
    "properties": {}
  },
  "topic_lookup_terms": {
    "type": "object",
    "properties": {
      "words": {
        "minItems": 1,
        "maxItems": 40,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "description": "引く語（1〜40語。各 40字まで）"
      },
      "runId": {
        "description": "渡すと、同じ回のほかの下書きで足す語も返す",
        "type": "string",
        "minLength": 1,
        "maxLength": 60
      }
    },
    "required": [
      "words"
    ]
  },
  "topic_find_words": {
    "type": "object",
    "properties": {
      "edition": {
        "description": "版（e:2026-11-15-12 の形か版の id）",
        "type": "string",
        "minLength": 1,
        "maxLength": 20
      },
      "date": {
        "description": "版の日付（YYYY-MM-DD。日本時間）",
        "type": "string",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
      },
      "slot": {
        "description": "版の枠（12 か 20）",
        "type": "string",
        "enum": [
          "12",
          "20"
        ]
      },
      "words": {
        "description": "見出しの語・一言で に含む語（5語まで）",
        "minItems": 1,
        "maxItems": 5,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        }
      }
    }
  },
  "topic_list_drafts": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      }
    },
    "required": [
      "runId"
    ]
  },
  "topic_get_draft": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "draft": {
        "type": "string",
        "minLength": 1,
        "maxLength": 20,
        "description": "下書きの id（d:01 の形。topic_save_draft の答え・topic_list_drafts で分かる）"
      },
      "cursor": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40,
        "description": "前の答えの最後にある「続きがあります（cursor: …）」の値をそのまま渡す"
      }
    },
    "required": [
      "runId",
      "draft"
    ]
  },
  "topic_begin_run": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "edition",
          "trial",
          "correction"
        ],
        "description": "回の種類（edition 版の回＝定期実行の依頼だけ・trial 試しの回＝クラウドに書かない・correction 訂正だけの回）"
      },
      "model": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "使っているモデルの名前（60字まで。記録の model に入る）"
      },
      "aiAsOf": {
        "description": "AI の知識の時点（YYYY-MM。まとめ役の知識がいつまでの物か。回に1つで、この回の言葉の記録に入る。下書きを置く回（版の回・試しの回）は要る）",
        "type": "string",
        "pattern": "^\\d{4}-(?:0[1-9]|1[0-2])$"
      },
      "probe": {
        "description": "試しの回だけ（sources 出どころごとの数・hosts 今は取らない府省の robots.txt の番号・terms 規約のページ）",
        "type": "string",
        "enum": [
          "sources",
          "hosts",
          "terms"
        ]
      },
      "skip": {
        "description": "試しの回だけ。probe から外す出どころの id",
        "maxItems": 20,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        }
      }
    },
    "required": [
      "kind",
      "model"
    ]
  },
  "topic_save_draft": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "model": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "使っているモデルの名前（60字まで。記録の model に入る）"
      },
      "replace": {
        "description": "照合の前の下書きを置き換える時、その下書きの id",
        "type": "string",
        "minLength": 1,
        "maxLength": 20
      },
      "word": {
        "type": "object",
        "properties": {
          "rank": {
            "type": "integer",
            "minimum": 1,
            "maximum": 30,
            "description": "版の中の順位（1〜30）"
          },
          "kind": {
            "type": "string",
            "enum": [
              "trend",
              "staple"
            ],
            "description": "種類（trend いま話題・staple 定番。きっかけの種類に合わせる）"
          },
          "subject": {
            "type": "string",
            "enum": [
              "term",
              "person"
            ],
            "description": "term 言葉・person 人（グループ・チーム・芸名も person）"
          },
          "field": {
            "type": "string",
            "enum": [
              "politics",
              "economy",
              "world",
              "law",
              "society",
              "science",
              "digital",
              "environment",
              "health",
              "culture"
            ],
            "description": "分野（politics・economy・world・law・society・science・digital・environment・health・culture）"
          },
          "word": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "termId": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 20,
                    "description": "辞書の語の id（t＋12字。topic_lookup_terms で引いた物）"
                  }
                },
                "required": [
                  "termId"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "new": {
                    "type": "object",
                    "properties": {
                      "key": {
                        "type": "string",
                        "description": "照らすための形（国などで中身の違う語は括弧の添え字を付ける。例「〇〇（日本）」）（60字まで）"
                      },
                      "term": {
                        "type": "string",
                        "description": "見出しの表記（40字まで）"
                      },
                      "aliases": {
                        "maxItems": 10,
                        "type": "array",
                        "items": {
                          "type": "string"
                        },
                        "description": "別の言い方（略語・英字の言い方・言い換え。無ければ []。10件まで・各 40字まで）"
                      },
                      "reading": {
                        "type": "string",
                        "description": "読み（reading と同じ値）（60字まで）"
                      },
                      "asOf": {
                        "description": "説明の時点（YYYY-MM。null = 時期で変わらない語（asOf と同じ値））",
                        "type": [
                          "string",
                          "null"
                        ]
                      }
                    },
                    "required": [
                      "key",
                      "term",
                      "aliases",
                      "reading",
                      "asOf"
                    ],
                    "additionalProperties": false,
                    "description": "辞書に無い語（辞書の束はコネクタが版を足す時に書く）"
                  }
                },
                "required": [
                  "new"
                ],
                "additionalProperties": false
              }
            ],
            "description": "見出しの語（辞書にある語は termId、辞書に無い語は new）"
          },
          "reading": {
            "type": "string",
            "description": "読み（ひらがな。英字の語はカタカナ）（60字まで）"
          },
          "asOf": {
            "description": "説明の時点（YYYY-MM。null = 時期で変わらない語）",
            "type": [
              "string",
              "null"
            ]
          },
          "oneLine": {
            "type": "string",
            "description": "一言で（60字まで）"
          },
          "what": {
            "type": "string",
            "description": "どういうもの？（500字まで）"
          },
          "why": {
            "type": "string",
            "description": "なぜ大事？（700字まで）"
          },
          "now": {
            "minItems": 1,
            "maxItems": 8,
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "t": {
                      "type": "string",
                      "const": "checked",
                      "description": "出典つきの文（この回に読んだ資料で確かめた事だけ）"
                    },
                    "text": {
                      "type": "string",
                      "description": "文（300字まで）"
                    },
                    "refs": {
                      "maxItems": 3,
                      "type": "array",
                      "items": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 2000
                      },
                      "description": "確かめた控え（1つ以上）（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）"
                    }
                  },
                  "required": [
                    "t",
                    "text",
                    "refs"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "t": {
                      "type": "string",
                      "const": "ai",
                      "description": "AI の知識の文（前置きはアプリが付ける）"
                    },
                    "text": {
                      "type": "string",
                      "description": "文（300字まで）"
                    }
                  },
                  "required": [
                    "t",
                    "text"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "t": {
                      "type": "string",
                      "const": "point",
                      "description": "決まった文「いまの動きは下の記事で確かめてください。」"
                    }
                  },
                  "required": [
                    "t"
                  ],
                  "additionalProperties": false
                }
              ]
            },
            "description": "いま世界では（1〜8個・1つの文 300字まで・合計 600字まで。point は1つまで）"
          },
          "view": {
            "type": "object",
            "properties": {
              "stances": {
                "maxItems": 4,
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string",
                      "description": "立場の名前（考えの中身の名前）（30字まで）"
                    },
                    "lean": {
                      "type": "string",
                      "enum": [
                        "change",
                        "keep",
                        "other"
                      ],
                      "description": "向き（change 今を変える側・keep 今を保つ側・other どちらでもない。並べ替えはコネクタ）"
                    },
                    "text": {
                      "type": "string",
                      "description": "いちばん強い形の言い分（300字まで）"
                    },
                    "refs": {
                      "maxItems": 3,
                      "type": "array",
                      "items": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 2000
                      },
                      "description": "持ち主や言い分の中の事実を確かめた控え（無ければ []）（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）"
                    }
                  },
                  "required": [
                    "name",
                    "lean",
                    "text",
                    "refs"
                  ],
                  "additionalProperties": false
                },
                "description": "立場（0 か 2〜4つ。1つは断る）"
              },
              "split": {
                "description": "どこで分かれるか（300字まで。null = 立場が無い）",
                "type": [
                  "string",
                  "null"
                ]
              },
              "paths": {
                "anyOf": [
                  {
                    "maxItems": 4,
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "stance": {
                          "type": "integer",
                          "minimum": 0,
                          "maximum": 3,
                          "description": "stances の添え字（この入力の並びの番号）"
                        },
                        "gain": {
                          "type": "string",
                          "description": "その向きへ進むと得る物（150字まで）"
                        },
                        "cost": {
                          "type": "string",
                          "description": "その向きへ進むと失う物（150字まで）"
                        }
                      },
                      "required": [
                        "stance",
                        "gain",
                        "cost"
                      ],
                      "additionalProperties": false
                    }
                  },
                  {
                    "type": "null"
                  }
                ],
                "description": "立場ごとに1つの進む先（null = 立場が無い）"
              },
              "note": {
                "description": "立場の分かれない言葉の見方（400字まで。null = 立場がある）",
                "type": [
                  "string",
                  "null"
                ]
              }
            },
            "required": [
              "stances",
              "split",
              "paths",
              "note"
            ],
            "additionalProperties": false,
            "description": "AI の見方（合計 800字まで。結びの文・利害の断りはアプリが付ける）"
          },
          "related": {
            "minItems": 1,
            "maxItems": 8,
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "termId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 20,
                      "description": "辞書の語の id（t＋12字。topic_lookup_terms で引いた物）"
                    },
                    "line": {
                      "type": "string",
                      "description": "一行の説明（100字まで）"
                    }
                  },
                  "required": [
                    "termId",
                    "line"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "new": {
                      "type": "object",
                      "properties": {
                        "key": {
                          "type": "string",
                          "description": "照らすための形（60字まで）"
                        },
                        "term": {
                          "type": "string",
                          "description": "表記（40字まで）"
                        },
                        "aliases": {
                          "maxItems": 10,
                          "type": "array",
                          "items": {
                            "type": "string"
                          },
                          "description": "別の言い方（無ければ []。10件まで・各 40字まで）"
                        },
                        "line": {
                          "type": "string",
                          "description": "一行の説明（100字まで）"
                        }
                      },
                      "required": [
                        "key",
                        "term",
                        "aliases",
                        "line"
                      ],
                      "additionalProperties": false,
                      "description": "辞書に無いつながる言葉"
                    }
                  },
                  "required": [
                    "new"
                  ],
                  "additionalProperties": false
                }
              ]
            },
            "description": "つながる言葉（1〜8語。語 40字・一行 100字まで）"
          },
          "trigger": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 20,
                "description": "いま話題: 候補の c0012（急上昇の語か発表）"
              },
              {
                "type": "object",
                "properties": {
                  "staple": {
                    "type": "string",
                    "enum": [
                      "deepen",
                      "field",
                      "basic"
                    ],
                    "description": "定番の種類（deepen 前の言葉のつながる言葉から・field 分野の巡り・basic その日の発表に出る基本の言葉）"
                  },
                  "from": {
                    "anyOf": [
                      {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 20,
                        "description": "辞書の語の id（t＋12字。topic_lookup_terms で引いた物）"
                      },
                      {
                        "type": "null"
                      }
                    ],
                    "description": "deepen の元の語の termId（ほかは null）"
                  }
                },
                "required": [
                  "staple",
                  "from"
                ],
                "additionalProperties": false
              }
            ],
            "description": "拾ったきっかけ（記録のきっかけ・記事への道しるべはコネクタが控えから作る）"
          },
          "backing": {
            "maxItems": 3,
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 2000
            },
            "description": "裏付けに読んだ控え（0〜3。説明の裏付けの URL・題・日時はコネクタが控えから書く）（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）"
          },
          "basis": {
            "type": "object",
            "properties": {
              "what": {
                "type": "object",
                "properties": {
                  "by": {
                    "type": "string",
                    "enum": [
                      "sources",
                      "ai",
                      "mixed"
                    ],
                    "description": "書いた元（sources 資料で確かめた・ai AI の知識・mixed 一部を資料で確かめた）"
                  },
                  "refs": {
                    "maxItems": 3,
                    "type": "array",
                    "items": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 2000
                    },
                    "description": "確かめた控え（sources・mixed は1つ以上、ai は []）（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）"
                  }
                },
                "required": [
                  "by",
                  "refs"
                ],
                "additionalProperties": false,
                "description": "どういうもの？を書いた元"
              },
              "why": {
                "type": "object",
                "properties": {
                  "by": {
                    "type": "string",
                    "enum": [
                      "sources",
                      "ai",
                      "mixed"
                    ],
                    "description": "書いた元（sources 資料で確かめた・ai AI の知識・mixed 一部を資料で確かめた）"
                  },
                  "refs": {
                    "maxItems": 3,
                    "type": "array",
                    "items": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 2000
                    },
                    "description": "確かめた控え（sources・mixed は1つ以上、ai は []）（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）"
                  }
                },
                "required": [
                  "by",
                  "refs"
                ],
                "additionalProperties": false,
                "description": "なぜ大事？を書いた元"
              }
            },
            "required": [
              "what",
              "why"
            ],
            "additionalProperties": false,
            "description": "AI の知識で書いた所の記録（いま世界では は文の種類から、AI の見方はいつも AI の知識）"
          },
          "aiIsParty": {
            "type": "boolean",
            "description": "AI に関わる言葉か（利害の断りの印）"
          },
          "searchExtra": {
            "description": "探す語に足す言葉（同じ表記で別の物が多い語だけ）（40字まで。null = 見出しの語だけで探す）",
            "type": [
              "string",
              "null"
            ]
          }
        },
        "required": [
          "rank",
          "kind",
          "subject",
          "field",
          "word",
          "reading",
          "asOf",
          "oneLine",
          "what",
          "why",
          "now",
          "view",
          "related",
          "trigger",
          "backing",
          "basis",
          "aiIsParty",
          "searchExtra"
        ],
        "additionalProperties": false,
        "description": "言葉の下書き（欄の名前は記録と同じ。AI の知識の時点は回から）"
      }
    },
    "required": [
      "runId",
      "model",
      "word"
    ]
  },
  "topic_check_draft": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "draft": {
        "type": "string",
        "minLength": 1,
        "maxLength": 20,
        "description": "下書きの id（d:01 の形。topic_save_draft の答え・topic_list_drafts で分かる）"
      },
      "model": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "使っているモデルの名前（60字まで。記録の model に入る）"
      },
      "claims": {
        "type": "integer",
        "minimum": 0,
        "maximum": 500,
        "description": "照合した事柄の件数（0〜500）"
      },
      "patches": {
        "maxItems": 60,
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80,
                  "description": "入力の欄の道（. でつなぎ、並びは 0 から。例 oneLine・now.1.text・view.stances.0.text・related.2・basis.what.by）"
                },
                "find": {
                  "type": "string",
                  "minLength": 1,
                  "description": "置き換える文の一部（その欄に1回だけ出る文）"
                },
                "to": {
                  "type": "string",
                  "description": "置き換えた後の文"
                },
                "why": {
                  "type": "string",
                  "enum": [
                    "name",
                    "date",
                    "number",
                    "quote",
                    "reason",
                    "overstate",
                    "notInSource",
                    "rule",
                    "term",
                    "subject",
                    "area",
                    "balance",
                    "verdict",
                    "knowledge",
                    "pick",
                    "copy",
                    "other"
                  ],
                  "description": "直した訳（name 固有名・date 日付・number 数字・quote 引用・reason 理由・overstate 言い過ぎ・notInSource 資料に無い・rule 決まり・term 言葉・subject 主体・area 区域や対象・balance 立場の並べ方・verdict 評価や判定・knowledge AI の知識・pick 選び方・copy 写し・other）"
                }
              },
              "required": [
                "path",
                "find",
                "to",
                "why"
              ],
              "additionalProperties": false
            },
            {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80,
                  "description": "入力の欄の道（. でつなぎ、並びは 0 から。例 oneLine・now.1.text・view.stances.0.text・related.2・basis.what.by）"
                },
                "set": {
                  "description": "決まった値・null・文にする（例 basis.what.by・subject・field・now.2 を { t: 'point' } に・now.2.t を ai に・searchExtra を null に。丸ごと替えられる並びは refs・backing・別名だけ）"
                },
                "why": {
                  "type": "string",
                  "enum": [
                    "name",
                    "date",
                    "number",
                    "quote",
                    "reason",
                    "overstate",
                    "notInSource",
                    "rule",
                    "term",
                    "subject",
                    "area",
                    "balance",
                    "verdict",
                    "knowledge",
                    "pick",
                    "copy",
                    "other"
                  ],
                  "description": "直した訳（name 固有名・date 日付・number 数字・quote 引用・reason 理由・overstate 言い過ぎ・notInSource 資料に無い・rule 決まり・term 言葉・subject 主体・area 区域や対象・balance 立場の並べ方・verdict 評価や判定・knowledge AI の知識・pick 選び方・copy 写し・other）"
                }
              },
              "required": [
                "path",
                "set",
                "why"
              ],
              "additionalProperties": false
            },
            {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80,
                  "description": "入力の欄の道（. でつなぎ、並びは 0 から。例 oneLine・now.1.text・view.stances.0.text・related.2・basis.what.by）"
                },
                "remove": {
                  "type": "boolean",
                  "const": true,
                  "description": "並びの要素を消す（now.2・related.4・backing.1・view.stances.2 など）"
                },
                "why": {
                  "type": "string",
                  "enum": [
                    "name",
                    "date",
                    "number",
                    "quote",
                    "reason",
                    "overstate",
                    "notInSource",
                    "rule",
                    "term",
                    "subject",
                    "area",
                    "balance",
                    "verdict",
                    "knowledge",
                    "pick",
                    "copy",
                    "other"
                  ],
                  "description": "直した訳（name 固有名・date 日付・number 数字・quote 引用・reason 理由・overstate 言い過ぎ・notInSource 資料に無い・rule 決まり・term 言葉・subject 主体・area 区域や対象・balance 立場の並べ方・verdict 評価や判定・knowledge AI の知識・pick 選び方・copy 写し・other）"
                }
              },
              "required": [
                "path",
                "remove",
                "why"
              ],
              "additionalProperties": false
            }
          ]
        },
        "description": "直す所（60まで。全部当たるか、何も当てない）"
      },
      "reject": {
        "description": "元の資料で確かめられず版に入れない時の短い訳（200字まで）",
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      }
    },
    "required": [
      "runId",
      "draft",
      "model",
      "claims",
      "patches"
    ]
  },
  "topic_add_words": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "items": {
        "minItems": 1,
        "maxItems": 5,
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "draft": {
              "type": "string",
              "minLength": 1,
              "maxLength": 20,
              "description": "下書きの id（d:01 の形。topic_save_draft の答え・topic_list_drafts で分かる）"
            },
            "rank": {
              "type": "integer",
              "minimum": 1,
              "maximum": 30,
              "description": "版の中の順位（1〜30）"
            }
          },
          "required": [
            "draft",
            "rank"
          ]
        },
        "description": "足す照合済みの下書き（1〜5件）"
      }
    },
    "required": [
      "runId",
      "items"
    ]
  },
  "topic_add_edition": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "order": {
        "minItems": 1,
        "maxItems": 30,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 60
        },
        "description": "版の言葉の並び（1〜30件。p:… か、足した下書きの d:…。見た信号の数・また話題に はコネクタが作る）"
      },
      "tokens": {
        "description": "使用量（分かる時だけ）",
        "type": "integer",
        "minimum": 0,
        "maximum": 9007199254740991
      }
    },
    "required": [
      "runId",
      "order"
    ]
  },
  "topic_add_edition_fail": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "reasonKind": {
        "type": "string",
        "enum": [
          "quota",
          "outage",
          "timeout",
          "no-sources",
          "other"
        ],
        "description": "作れなかった訳の種類（quota 使用量の上限・outage 障害・timeout 時間切れ・no-sources 確かめの済んだ言葉が足りない・other）"
      },
      "reason": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200,
        "description": "画面に出す短い訳（200字まで）"
      }
    },
    "required": [
      "runId",
      "reasonKind",
      "reason"
    ]
  },
  "topic_add_correction": {
    "type": "object",
    "properties": {
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "topic_begin_run が返した回の id（r202611191016-ab12 の形）"
      },
      "model": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "使っているモデルの名前（60字まで。記録の model に入る）"
      },
      "topic": {
        "type": "string",
        "minLength": 1,
        "maxLength": 60,
        "description": "言葉の指し方（p:＋8字の短い id か、言葉の id そのもの）"
      },
      "text": {
        "type": "string",
        "minLength": 1,
        "maxLength": 300,
        "description": "何がどう誤りで、正しくは何か（ふつうの文。300字まで）"
      }
    },
    "required": [
      "runId",
      "model",
      "topic",
      "text"
    ]
  }
}

export const ADD_OUTPUT_SCHEMA: Record<string, unknown> = {
  "type": "object",
  "properties": {
    "created": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "label"
        ]
      }
    },
    "skipped": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "ref": {
            "type": "string"
          },
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "ref",
          "reason"
        ]
      }
    }
  },
  "required": [
    "created",
    "skipped"
  ]
}
