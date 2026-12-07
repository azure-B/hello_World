# 보류 121개 파일별 재검토 결과

작성일: 2026-11-04. 원본 파일 단위이며 청취 확정 라벨이 아니다.

**추가 분류 0개. 최종 0=48개, 1=62개, 2=38개, 보류=121개.**

## 보류 사유 조합 (중복 없는 집계)

| 최초 보류 조건 조합 | 파일 수 |
|---|---:|
| 음량에 따른 등급 변동 + 경계 ±3점 | 15 |
| 경계 ±3점 | 21 |
| 5초 미만 | 38 |
| 음량에 따른 등급 변동 | 8 |
| 방해음 우세 | 35 |
| 5초 미만 + 방해음 우세 | 4 |

조건별 중복 집계는 5초 미만 42, 방해음 39, 경계 36, 음량 변동 23이다. 조합별 합계는 121이다.

## 추가 검사 결과

44개를 네 음량 조건과 2,000회 시간 블록 재표집으로 검사했다. 음량 변동 25개, 시간 변동 19개로 모두 보류 유지했다. 나머지 77개는 길이·방해음 문제가 남아 있다.

안정성 비율은 실제 혼잡도 분류 정확도가 아니다. 네 음량 조건의 등급이 다르면 안정성 수치가 높더라도 분류하지 않는다. 상세 방법은 [AUDIO_LABELING.md](AUDIO_LABELING.md)를 참조한다.

## 파일별 목록

음량별 후보는 원본 / −1.5 / −3 / 약 −6.02 dB 순서다. `—`는 검사 대상 제외를 뜻한다. 파일명은 원본 추적용이며 라벨 계산에 사용하지 않았다.

| ID | 원본 파일명 | 길이(초) | 최초 보류 사유 | 원본 상대점수 | 음량별 후보 | 시간 안정성 비율 | 재검토 결과 |
|---|---|---:|---|---:|---|---:|---|
| audio_011 | 0001601_Amusement_Park_Prater_in_Vienna_Austria_1_.wav | 8.359 | 음량에 따른 등급 변동; 경계 ±3점 | 40.58 | 1 / 1 / 0 / 0 | 21.4% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_012 | 0001629_in_cafe_2.wav | 26.838 | 경계 ±3점 | 62.04 | 1 / 1 / 1 / 1 | 69.7% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_017 | 0002630_movieambience3.wav | 7.784 | 경계 ±3점 | 36.91 | 0 / 0 / 0 / 0 | 74.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_018 | 0002672_University_Indoor_crowd_auditorium_1.wav | 10.396 | 경계 ±3점 | 39.01 | 0 / 0 / 0 / 0 | 48.2% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_022 | 0003512_Group_Talk_of_a_crowd.wav | 7.314 | 음량에 따른 등급 변동; 경계 ±3점 | 40.58 | 1 / 0 / 0 / 0 | 44.9% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_024 | 0003593_R15-72-Men_Talking_and_Arguing.wav | 17.655 | 음량에 따른 등급 변동; 경계 ±3점 | 64.14 | 1 / 1 / 2 / 2 | 42.9% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_031 | 0004697_S12-10_Low_crowd_murmur_and_bell_ring.wav | 17.485 | 경계 ±3점 | 39.27 | 0 / 1 / 1 / 0 | 50.6% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_032 | 0004756_CRWDWalla_Conference_Room_Walla_American_English_02_ShaneVincent_GSC24_FUMA-AmbeoVR.wav | 23.689 | 음량에 따른 등급 변동; 경계 ±3점 | 40.58 | 1 / 0 / 0 / 0 | 17.7% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_033 | 0004909_G28-02-Interior_Crowds_Murmuring.wav | 19.076 | 경계 ±3점 | 37.43 | 0 / 0 / 0 / 0 | 65.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_038 | 0005237_CREAHmn_Crowd_Of_Zombies_Groaning_Increasing_Intensity_ShaneVincent_GSC24_XY-AKG214-96k.wav | 23.365 | 음량에 따른 등급 변동; 경계 ±3점 | 41.36 | 1 / 0 / 0 / 0 | 0.5% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_048 | 0006207_Generic_Crowd_Noise.wav | 1.940 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_050 | 0006316_ambience_cafe_burger_king_city_Moscow.wav | 6.240 | 음량에 따른 등급 변동 | 71.20 | 2 / 2 / 2 / 1 | 0.7% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_051 | 0006603_R08-19-Pre-Teens_in_School_Yard.wav | 22.582 | 음량에 따른 등급 변동; 경계 ±3점 | 39.79 | 1 / 0 / 0 / 0 | 5.3% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_053 | 0007354_crowd_int_high_school_hallway_light_girls_voices_nearby_short.wav | 15.349 | 음량에 따른 등급 변동 | 48.69 | 1 / 1 / 1 / 0 | 47.9% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_058 | 0010362_peopletalking.wav | 0.865 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_066 | 0000563_chattering_crowd.wav | 13.686 | 음량에 따른 등급 변동 | 43.19 | 1 / 1 / 1 / 0 | 28.2% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_073 | 0001525_NensFesta_1.wav | 26.516 | 음량에 따른 등급 변동; 경계 ±3점 | 65.45 | 2 / 2 / 2 / 1 | 29.9% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_079 | 0002436_Crowd3.wav | 25.565 | 경계 ±3점 | 36.91 | 0 / 0 / 0 / 0 | 78.6% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_081 | 0002522_M_Murmur_-_Staggered.wav | 11.889 | 음량에 따른 등급 변동; 경계 ±3점 | 41.36 | 1 / 1 / 1 / 0 | 20.1% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_082 | 0002609_050811_-_Rijeka_-_Peek_and_Poke_-_Laetita_Sonami.wav | 20.382 | 경계 ±3점 | 37.70 | 0 / 0 / 0 / 0 | 79.3% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_084 | 0002616_Crowd2.wav | 20.666 | 경계 ±3점 | 37.70 | 0 / 0 / 0 / 0 | 85.5% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_085 | 0002696_Cello_Crowd_Ambience.wav | 23.325 | 음량에 따른 등급 변동; 경계 ±3점 | 42.41 | 1 / 0 / 0 / 0 | 0.0% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_087 | 0002819_Symphony_Warm_Up.wav | 24.921 | 경계 ±3점 | 37.96 | 0 / 0 / 0 / 0 | 64.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_089 | 0003504_people_talking_at_bar.wav | 14.790 | 음량에 따른 등급 변동 | 60.99 | 1 / 1 / 2 / 2 | 22.3% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_095 | 0004116_cyclonesbaseballgamegeneralcrowdnoisefaintannouncements.wav | 19.278 | 경계 ±3점 | 63.61 | 1 / 1 / 1 / 1 | 93.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_097 | 0004419_Crowd_noise_at_parade.wav | 7.572 | 음량에 따른 등급 변동; 경계 ±3점 | 67.02 | 2 / 2 / 1 / 1 | 3.2% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_104 | 0005225_S13-05_Light_cafe_background_walla_could_be_party_some_cuts.wav | 24.465 | 경계 ±3점 | 67.54 | 2 / 2 / 2 / 2 | 61.0% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_106 | 0005816_crowd_int_high_school_cafeteria_medium_seniors_busy_heavy_echo_light_electric_buzz.wav | 23.388 | 경계 ±3점 | 37.70 | 0 / 0 / 0 / 0 | 68.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_108 | 0005939_AMBIENCE_MANIFESTATION_SANT_CELONI_APPLAUSE_PLAÇA_SANT_CELONI_.wav | 21.864 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_110 | 0006449_CRWDWalla_Conference_Room_Walla_American_English_02_ShaneVincent_GSC24_XY-AKG214-96k.wav | 23.689 | 음량에 따른 등급 변동; 경계 ±3점 | 62.83 | 1 / 2 / 2 / 2 | 29.8% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_112 | 0006664_Medium-Sized_Crowd_Background_Noise.wav | 4.274 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_114 | 0007416_crowd_int_large_theater_lobby_quebecois_voices4_Montreal_Canada.wav | 19.353 | 음량에 따른 등급 변동; 경계 ±3점 | 61.78 | 1 / 1 / 1 / 2 | 51.2% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_121 | 0000098_applause_02.wav | 8.130 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_123 | 0000158_Boo_1_yousuck_.wav | 2.519 | 5초 미만; 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_124 | 0000209_small_crowd_applause_16.wav | 8.497 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_127 | 0000491_Gasp_2_with_wonder.wav | 3.150 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_130 | 0000632_Approx_800_Clapping_2.wav | 7.535 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_131 | 0000639_VOC_220703-2034_FR_AsianScream.wav | 4.267 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_133 | 0000670_Applause_One.wav | 8.777 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_136 | 0000963_01080_children_applause_34.wav | 10.624 | 경계 ±3점 | 62.04 | 1 / 1 / 1 / 1 | 94.2% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_138 | 0001012_Small_Crowd_Applause_1.wav | 7.841 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_139 | 0001056_Applause.wav | 21.438 | 음량에 따른 등급 변동 | 47.12 | 1 / 1 / 1 / 0 | 35.5% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_140 | 0001115_applause_3_church.wav | 10.500 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_141 | 0001245_Crowd_small_Laugh_.wav | 3.624 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_143 | 0001368_Approx_800_Clapping_3.wav | 11.671 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_145 | 0001378_Applause_15_seconds.wav | 15.500 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_146 | 0001393_small_applause.wav | 17.542 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_147 | 0001427_Applause_2.wav | 6.067 | 경계 ±3점 | 37.96 | 0 / 0 / 0 / 0 | 63.9% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_148 | 0001441_240615-14_FR_Applause_indoor.wav | 18.060 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_150 | 0001471_Crowd_Scared_People.wav | 1.231 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_151 | 0001489_Wow.wav | 2.302 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_152 | 0001495_240615-12_Applause_indoor.wav | 16.730 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_153 | 0001602_Applause_03.wav | 8.674 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_154 | 0001618_The_sound_of_one_dude_clapping.wav | 3.855 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_155 | 0001656_Lachen_2.wav | 3.007 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_156 | 0001684_Applause_3.wav | 17.200 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_157 | 0001697_Audience_Gasping.wav | 3.944 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_158 | 0001698_Clapping_hands.wav | 2.133 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_159 | 0001756_Concert_audience_applause_1.wav | 12.567 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_161 | 0001767_Concert_audience_applause_2.wav | 15.323 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_163 | 0001788_clapping.wav | 17.000 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_166 | 0001930_raw_recital_applause.wav | 9.613 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_167 | 0001936_240615-07_FR_Applause_indoor.wav | 12.246 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_168 | 0001942_small_group_laugh_3.wav | 1.915 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_169 | 0001943_Gasp_4.wav | 1.033 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_174 | 0002022_smallAudienceClapsYuhuu.wav | 6.850 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_175 | 0002067_100_STUDENTS_CHEERING.wav | 18.624 | 경계 ±3점 | 61.78 | 1 / 1 / 1 / 1 | 86.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_177 | 0002086_applause_13sec_2.wav | 13.164 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_178 | 0002087_Crowd_clapping.wav | 5.309 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_179 | 0002105_SW_DHBP_Applause_3.wav | 19.549 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_181 | 0002157_Ehh_Walla_.wav | 1.512 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_182 | 0002265_audience_applause.wav | 4.023 | 5초 미만; 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_186 | 0002376_220625-05_FR_Applause.wav | 14.050 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_187 | 0002386_AN_concerte_hall-01.wav | 7.901 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_190 | 0002497_well_done.wav | 11.895 | 경계 ±3점 | 62.30 | 1 / 1 / 1 / 1 | 85.4% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_191 | 0002521_M_Short_approval_-_staggered_alt.wav | 7.375 | 경계 ±3점 | 61.78 | 1 / 1 / 1 / 1 | 54.0% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_192 | 0002523_S_Long_Applause_-_staggered2.wav | 13.375 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_194 | 0002535_R16-03-Audience_Laughing.wav | 9.970 | 음량에 따른 등급 변동; 경계 ±3점 | 64.40 | 1 / 2 / 2 / 2 | 31.0% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_197 | 0002667_University_Indoor_crowd_auditorium_applause_7.wav | 3.713 | 5초 미만; 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_198 | 0002670_University_Indoor_crowd_auditorium_applause_3.wav | 2.775 | 5초 미만; 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_205 | 0003417_Clapping_.wav | 7.047 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_206 | 0003536_Small_Crowd_Laughing.wav | 4.567 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_207 | 0003660_CRWDReac_Crowd_Gasping_In_Surprise_Voiced_02_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 4.465 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_209 | 0004269_Sighs2_ses1.wav | 1.753 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_211 | 0004285_applause_applaud_clap.wav | 7.988 | 음량에 따른 등급 변동; 경계 ±3점 | 41.88 | 1 / 1 / 1 / 0 | 44.6% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_213 | 0004324_Cheerful_clapping_laughing_crowd_s_applause.wav | 7.663 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_215 | 0004432_00499_theatre_courtain_1.wav | 13.000 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_216 | 0004491_Gasp_.wav | 1.588 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_224 | 0005333_croc-11.wav | 9.091 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_225 | 0005377_CrowdShout_1.wav | 4.833 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_228 | 0005641_CRWDReac_Crowd_Gasping_In_Surprise_Quick_02_ShaneVincent_GSC24_BIN-AmbeoVR.wav | 2.352 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_229 | 0005651_CRWDApls_Loud_Applause_01_ShaneVincent_GSC24_BIN-AmbeoVR.wav | 11.313 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_230 | 0005664_CRWDReac_Crowd_Gasping_In_Surprise_Unvoiced_Short_ShaneVincent_GSC24_XY-AKG214-96k.wav | 1.872 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_231 | 0005666_CRWDReac_Crowd_Gasping_In_Surprise_Quick_04_ShaneVincent_GSC24_XY-AKG214-96k.wav | 2.426 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_235 | 0006477_croc-18.wav | 14.500 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_236 | 0006481_CRWDCheer_Short_Affirmative_Cheer_ShaneVincent_GSC24_XY-AKG214-96k.wav | 2.929 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_237 | 0006486_CRWDCele_Large_Crowd_Unison_Surprise_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 3.782 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_238 | 0006551_CRWDReac_Crowd_Gasping_In_Surprise_Quick_03_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 2.870 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_239 | 0006605_CRWDLaff_Silly_Fake_Laugh_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 4.079 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_240 | 0006870_University_Indoor_crowd_auditorium_applause_1.wav | 8.839 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_241 | 0006957_CRWDMisc_Group_Inhale_Mouth_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 3.412 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_242 | 0007005_CRWDMisc_Undefined_Crowd_Noises_ShaneVincent_GSC24_MSDEC-MKH435-Spirit.wav | 9.835 | 음량에 따른 등급 변동 | 50.26 | 1 / 1 / 1 / 0 | 23.8% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_243 | 0007013_CRWDLaff_Short_Polite_Laugh_01_ShaneVincent_GSC24_MSDEC-MKH435-Spirit.wav | 3.268 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_244 | 0007015_CRWDLaff_Short_Genuine_Laugh_ShaneVincent_GSC24_MSDEC-MKH435-Spirit.wav | 2.650 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_245 | 0007062_CRWDLaff_Short_Polite_Laugh_02_ShaneVincent_GSC24_FUMA-AmbeoVR.wav | 2.208 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_246 | 0007152_CRWDReac_Crowd_Gasping_In_Surprise_Scattered_ShaneVincent_GSC24_XY-AKG214-96k.wav | 2.016 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_249 | 0007536_snd_clebration.wav | 4.899 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_251 | 0007625_USG_Cris_2.wav | 6.758 | 음량에 따른 등급 변동 | 69.37 | 2 / 2 / 2 / 1 | 32.7% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_254 | 0008009_CRWDMisc_Soft_Then_Loud_Random_Crowd_Noises_ShaneVincent_GSC24_SpacedOmni-MK012.wav | 6.672 | 음량에 따른 등급 변동 | 45.81 | 1 / 1 / 0 / 0 | 0.0% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_256 | 0008079_group_applause1.wav | 5.649 | 경계 ±3점 | 40.05 | 1 / 1 / 1 / 1 | 60.3% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_257 | 0008110_Kids_clapping_Plougras.wav | 15.667 | 경계 ±3점 | 39.01 | 0 / 0 / 0 / 0 | 58.8% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_258 | 0008128_A_Nova_Encore_Claps_Clap_Applause_Cheer_-_Nova_Sound.wav | 4.385 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_260 | 0008169_Suspense_ending_in_cheers.wav | 5.970 | 경계 ±3점 | 40.31 | 1 / 0 / 0 / 1 | 47.6% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_261 | 0008258_Applause_2.wav | 8.073 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_262 | 0008316_opening_applause.wav | 15.801 | 음량에 따른 등급 변동; 경계 ±3점 | 42.15 | 1 / 1 / 1 / 0 | 33.1% | 추가 음량 조건에서도 등급이 달라져 보류 유지 |
| audio_263 | 0008321_Applause_3.wav | 12.000 | 방해음 우세 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_264 | 0008355_clap.wav | 0.287 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_265 | 0008579_Cheers.wav | 4.682 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_267 | 0008876_YEAHclaps.wav | 5.224 | 경계 ±3점 | 62.57 | 1 / 1 / 1 / 1 | 87.6% | 구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지 |
| audio_268 | 0009675_Crowd-ahh_2.wav | 3.519 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
| audio_269 | 0010430_two_a.wav | 0.781 | 5초 미만 | — | — | — | 길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지 |
