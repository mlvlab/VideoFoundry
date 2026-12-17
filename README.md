<div align="center">

<a href="https://mlvlab.github.io/VideoFoundry/"><img src="https://raw.githubusercontent.com/mlvlab/VideoFoundry/gh-pages/static/readme/banner.webp" width="100%" alt="VideoFoundry: A Self-Evolving Agentic Data Engine for Scalable Video Collection and Annotation"></a>

<br>

[Seohyun Lee](https://www.seohyunleee.com/)<sup>1*</sup> · [Dohwan Ko](https://ikodoh.github.io/)<sup>2*</sup> · [Jihwan Park](https://jihwanp.github.io/)<sup>1</sup> · [Jinyoung Park](https://pjin0.github.io/)<sup>1</sup> · [Sihyeon Kim](https://blacktime14.github.io/)<sup>2</sup> · [Joonmyung Choi](https://joonmyungchoi.github.io/)<sup>2</sup><br>
[Jaewon Chu](https://jaewonchu.github.io/)<sup>2</sup> · Heera Kim<sup>3</sup> · Noo-ri Kim<sup>3</sup> · Minho Kim<sup>3</sup> · [Hyunwoo J. Kim](https://www.hyunwoojkim.com/home)<sup>1†</sup>

<sup>1</sup>KAIST &nbsp;·&nbsp; <sup>2</sup>Korea University &nbsp;·&nbsp; <sup>3</sup>Hanwha Vision<br>
<sub><sup>*</sup>Equal contribution &nbsp; <sup>†</sup>Corresponding author</sub>

<br>

[![arXiv](https://img.shields.io/badge/arXiv-2612.26190-b31b1b?style=for-the-badge&logo=arxiv&logoColor=white)](https://arxiv.org/abs/2612.26190)
[![Project Page](https://img.shields.io/badge/Project_Page-ff8a1f?style=for-the-badge&logo=googlechrome&logoColor=white)](https://mlvlab.github.io/VideoFoundry/)
[![Teaser](https://img.shields.io/badge/%E2%96%B6_Teaser-90_sec-338ced?style=for-the-badge)](https://mlvlab.github.io/VideoFoundry/#video)
![Code](https://img.shields.io/badge/Code-coming_soon-55607a?style=for-the-badge&logo=github&logoColor=white)
![Models](https://img.shields.io/badge/Models-coming_soon-55607a?style=for-the-badge&logo=huggingface&logoColor=white)

</div>

<br>

**VideoFoundry** turns a benchmark description into training data for a target VideoLLM. It collects its own videos, annotates them, and rewrites both its search queries and its annotation policy from verifier feedback.

<p align="center">
<a href="https://mlvlab.github.io/VideoFoundry/#tour"><img src="https://raw.githubusercontent.com/mlvlab/VideoFoundry/gh-pages/static/readme/pour.webp" width="92%" alt="Collected videos are poured from the furnace onto the annotation line"></a>
<br>
<a href="https://mlvlab.github.io/VideoFoundry/#video"><b>▶ Watch the 90-second teaser</b></a>
</p>

<table>
<tr>
<td align="center" valign="top" width="50%"><img src="https://raw.githubusercontent.com/mlvlab/VideoFoundry/gh-pages/static/img/robot_collector.png" height="64" alt=""><br><b>Video Collector</b><br><sub>Searches YouTube with generated queries. A verifier accepts or rejects every video, and its feedback rewrites the next queries.</sub></td>
<td align="center" valign="top" width="50%"><img src="https://raw.githubusercontent.com/mlvlab/VideoFoundry/gh-pages/static/img/robot_annotator.png" height="64" alt=""><br><b>Video Annotator</b><br><sub>Annotates the videos under a policy. The target VideoLLM is trained and scored on validation videos, and that feedback revises the policy.</sub></td>
</tr>
</table>

## 🚧 Code

**Code will be released soon.**

## 📝 Citation

```bibtex
@article{lee2026videofoundry,
  title   = {VideoFoundry: A Self-Evolving Agentic Data Engine for
             Scalable Video Collection and Annotation},
  author  = {Lee, Seohyun and Ko, Dohwan and Park, Jihwan and Park, Jinyoung and
             Kim, Sihyeon and Choi, Joonmyung and Chu, Jaewon and Kim, Heera and
             Kim, Noo-ri and Kim, Minho and Kim, Hyunwoo J.},
  journal = {arXiv preprint arXiv:2612.26190},
  year    = {2026}
}
```
