# Model Training Report

| Model             |   Accuracy |   Precision |   Recall |   F1-Score |   ROC-AUC |    AUPRC |
|:------------------|-----------:|------------:|---------:|-----------:|----------:|---------:|
| Random Forest     |   0.991004 |    0.9      | 0.9      |   0.9      |  0.999267 | 0.986169 |
| XGBoost           |   0.994003 |    0.90625  | 0.966667 |   0.935484 |  0.999529 | 0.99027  |
| LightGBM          |   0.995502 |    0.909091 | 1        |   0.952381 |  0.999581 | 0.991119 |
| Stacking Ensemble |   0.994003 |    0.90625  | 0.966667 |   0.935484 |  0.999529 | 0.990619 |

*The ensemble model utilizes RandomForest, XGBoost, and LightGBM base models with a LogisticRegression meta-classifier, trained on SMOTE-resampled bank transactions.*