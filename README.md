# VideoFoundry

**A Self-Evolving Agentic Data Engine for Scalable Video Collection and Annotation**

[Project page](https://mlvlab.github.io/VideoFoundry/) · [Code](https://github.com/seohyun8825/videofoundry_code) · [Models](https://huggingface.co/VideoFoundry)

Seohyun Lee<sup>1*</sup>, Dohwan Ko<sup>2*</sup>, Jihwan Park<sup>1</sup>, Jinyoung Park<sup>1</sup>, Sihyeon Kim<sup>2</sup>, Joonmyung Choi<sup>2</sup>, Jaewon Chu<sup>2</sup>, Heera Kim<sup>3</sup>, Noo-ri Kim<sup>3</sup>, Minho Kim<sup>3</sup>, Hyunwoo J. Kim<sup>1†</sup>

<sup>1</sup>KAIST · <sup>2</sup>Korea University · <sup>3</sup>Hanwha Vision · <sup>*</sup>Equal contribution · <sup>†</sup>Corresponding author

[![VideoFoundry](assets/overview.jpg)](https://mlvlab.github.io/VideoFoundry/)

VideoFoundry builds domain-relevant training data for a target VideoLLM from a benchmark
description alone. It is made of two self-evolving multi-agent systems:

- **Video Collector** retrieves videos from YouTube with generated search queries. A Video
  Verifier checks every candidate, a Video Editor trims the useful segment, and the verifier's
  feedback rewrites the next round of queries.
- **Video Annotator** generates QA annotations under an annotation policy. The target VideoLLM
  is trained on them, an Annotation Verifier scores its answers on held-out validation videos,
  and the policy is revised from that feedback.

## Repository layout

| Where | What |
|---|---|
| [`seohyun8825/videofoundry_code`](https://github.com/seohyun8825/videofoundry_code) | Official code: data engine, training and evaluation |
| [`huggingface.co/VideoFoundry`](https://huggingface.co/VideoFoundry) | Trained models |
| `gh-pages` branch of this repository | Source of the project page |

## Citation

```bibtex
@article{lee2026videofoundry,
  title   = {VideoFoundry: A Self-Evolving Agentic Data Engine for
             Scalable Video Collection and Annotation},
  author  = {Lee, Seohyun and Ko, Dohwan and Park, Jihwan and Park, Jinyoung and
             Kim, Sihyeon and Choi, Joonmyung and Chu, Jaewon and Kim, Heera and
             Kim, Noo-ri and Kim, Minho and Kim, Hyunwoo J.},
  year    = {2026}
}
```
