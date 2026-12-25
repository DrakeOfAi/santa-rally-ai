# Santa Rally AI

**DrakeOfAi** · [한국어 / English dashboard](https://drakeofai.github.io/santa-rally-ai/) · [분석 결과](RESULTS.md) · [자료와 방법](METHODS.md)

매년 12월의 마지막 5거래일과 다음 해 1월의 첫 2거래일에 집중한 이벤트 연구입니다. 방향과 수익률을 따로 예측하고, Ridge가 이전에 틀린 값만으로 작은 PyTorch 신경망을 훈련합니다. 계절 효과가 일반 거래일보다 우월한지는 이 표본으로 판단할 수 없습니다.

![Snowy alpine study banner](site/assets/winter.jpg)

## 바로 보기

`site/index.html`을 열면 한국어로 시작합니다. EN 선택은 브라우저에 저장됩니다. 자산별 막대를 누르면 연도별 탐색으로 이동합니다. 한 자산의 최대 네 시즌 또는 같은 기간 세 자산을 비교할 수 있습니다. 비트코인은 미국 거래일과 UTC 달력일을 전환할 수 있습니다. 모델 실험실에서 검증 기간, 확률 모델, 특성 기여도를 바꿔 보세요.

2026년 12월 24일 종가까지 반영한 첫 릴리스입니다. 2026–2027 미국 거래일 기준으로는 1/7이 관측됐습니다. 12월 23일까지의 정보로 계산한 사전 추정입니다. 과거 시점에 실제 배포해 기록한 실시간 신호는 아닙니다.

| 자산 | 완료 시즌 | 과거 상승 | 평균 | 중앙값 | 시험 MAE, Ridge → Ridge + MLP |
|---|---:|---:|---:|---:|---:|
| NASDAQ Composite | 55 | 40 | 1.60% | 1.56% | 2.50 → 2.35%p |
| S&P 500 | 76 | 58 | 1.25% | 1.21% | 1.75 → 1.86%p |
| BTC · 미국 거래일 | 16 | 8 | 8.53% | 0.06% | 6.08 → 6.34%p |
| BTC · UTC | 16 | 10 | 4.69% | 2.68% | 2.94 → 4.62%p |

최근 시험 구간의 주가지수 수익률은 과거 평균을 쓰는 편이 선택 모델보다 정확했습니다. 작은 표본에서 모델 복잡도가 성과를 보장하지 않습니다. BTC의 시험 표본은 네 개뿐입니다. 예측 구간은 참고용이며 투자 권유가 아닙니다.

## 재실행

Python 3.12 이상과 CPU만 필요합니다. macOS Apple Silicon에서 가상환경을 권장합니다. 공식 XGBoost가 libomp를 찾지 못하면 Homebrew의 `libomp`가 필요할 수 있습니다. 신경망은 CPU 한 스레드, 포레스트는 한 작업으로 제한합니다.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m rally.collect
python -m rally.build --year "$(cat .cache/year)"
python -m unittest discover -s tests -v
python -m http.server 8000 --directory site
```

[로컬 대시보드](http://localhost:8000) · VS Code에서 `.venv`를 Python 인터프리터로 선택하세요. 인터넷이 없어도 이미 생성된 정적 파일은 열립니다. 새로 수집할 때는 무료 공개 소스에 접속할 수 있어야 합니다. 지수 시세는 각 지수 제공처에 바로 연결하고 비트코인 시세 창만 열 때 TradingView를 불러옵니다.

기준 릴리스를 재현하려면 패키지 설치 후 새 시세를 수집하기 전에 `python -m rally.sample`을 실행하세요. `research/features.json`에는 모형 입력인 직전 5일·20일 수익률과 일간 변동성, 목표값인 최종 수익률, 시장 구분에 쓰는 YTD와 금리 변화만 들어 있습니다. 배포 환경에서는 공식 XGBoost도 비교에 포함합니다. 위의 표와 RESULTS.md는 Mac 최초 실행 결과입니다. 기본 푸시 검증은 이 파생 표본으로 모델을 다시 학습합니다.

소유자 전용 로컬 사본은 공개 대상에서 제외됩니다.

```sh
python -m rally.build --year "$(cat .cache/year)" --private
python -m rally.bundle
```

`outputs/Santa-Rally-AI.html`을 개인용으로 여세요. 직접 준비한 `.cache/ohlcv.json`이 있다면 부가 시세도 포함됩니다. 예시는 `{"nas":{"YYYY-MM-DD":[open,high,low,close,volume]}}` 구조이며 키는 nas, sp, btc입니다. 자동 수집기는 분석에 필요한 종가 중심으로 동작합니다.

## 검증 및 배포

- `node tests/ui.mjs`는 Node 20 이상에서 한국어와 영어, 비교 기능 및 차트 좌표를 검사합니다.
- `python -m pip install playwright`, `python -m playwright install chromium` 후 `python tests/browser_check.py`로 1440px, 390px, 320px 화면과 컨트롤을 검사합니다.
- 저장소 Settings → Pages → Source에서 GitHub Actions를 선택합니다. main 푸시는 커밋된 스냅샷을 검사하고 정적 `site/`만 배포합니다. Python 서버와 유료 API는 필요 없습니다.
- Actions → Check and deploy → Run workflow의 refresh 옵션으로 재수집할 수 있습니다. 자동 실행은 매년 12월 23~31일과 1월 1~10일 UTC 06:41입니다. 공개 저장소의 예약 실행은 장기간 비활성 시 꺼질 수 있습니다. [GitHub 일정 문서](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
- 예약 갱신은 `python -m rally.refresh`로 기존 시즌을 고정하고 2026년부터 해당 연말 구간만 갱신합니다. 주가지수는 Yahoo Finance를 조회하고 결측 시 FRED로 확인합니다. BTC는 Bitstamp 보관본을 사용합니다. 2027년 이후 금리 구분은 전체 자료를 다시 산출하기 전까지 빠질 수 있습니다. 재학습 시 결과물만 Pages에 올립니다. 소스 브랜치의 스냅샷은 자동 커밋하지 않습니다. 오래된 스냅샷을 가진 브랜치를 푸시한 경우 refresh를 실행하세요. 수집 실패나 검사 실패 시 배포 작업은 시작되지 않습니다.
- 원시 데이터, 내부 산출물, 토큰과 개인 경로를 커밋하지 마세요. 공개판은 일부 시세를 숨기고 직접 계산한 수익률을 표시합니다. [Pages 설정 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 코드 탐색

| 경로 | 내용 |
|---|---|
| `rally/collect.py` | 원천 CSV 스트리밍, 허용 날짜 선별, 누락 검사 |
| `rally/events.py` | 거래일, 직전 특성, 수익률, 시장 구간, 신뢰구간 |
| `rally/models.py` | 순차 검증, 선택 규칙, 회귀 및 분류, SHAP |
| `rally/neural.py` | 역전파, 조기 종료, 층별 그래디언트 계측 |
| `rally/build.py` | 공개와 비공개용 데이터 분리 |
| `site/` | 빌드 도구가 필요 없는 HTML, CSS, JS, SVG |
| `tests/` | 누수, 계산, 언어, 상태 전환, 브라우저 검사 |

## English

Each row is one December–January season. The study tracks price returns over the last five US sessions of December and first two of January. A separate Bitcoin calendar study uses seven UTC days. Past-only expanding folds feed a small residual network. The holdout shows limited generalization. Choose EN in the header for per-season paths, model diagnostics and calibration. This is a noncommercial educational project, not investment advice.

Coin Metrics Community data © Coin Metrics, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), transformed into seasonal returns. All trademarks belong to their respective owners. No affiliation or endorsement is implied.
