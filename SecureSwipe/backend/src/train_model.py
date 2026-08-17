import os
import joblib
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier, StackingClassifier
from sklearn.linear_model import LogisticRegression
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
from imblearn.over_sampling import SMOTE
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, average_precision_score

from bank_preprocess import BankPreprocessPipeline, FEATURE_COLS

def train_and_evaluate():
    # Load generated dataset
    data_path = os.path.join(os.path.dirname(__file__), "..", "bank_transactions_dataset.csv")
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Dataset file not found at {data_path}. Please run generate_dataset.py first.")
        
    df = pd.read_csv(data_path)
    
    # Separate features and target
    X = df[FEATURE_COLS]
    y = df['label']
    
    # Split into train and test (stratified due to class imbalance)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    
    print(f"Original training shape: {X_train.shape}, positive class count: {y_train.sum()}")
    
    # Apply SMOTE to training set
    smote = SMOTE(random_state=42)
    X_train_res, y_train_res = smote.fit_resample(X_train, y_train)
    
    print(f"Resampled training shape: {X_train_res.shape}, positive class count: {y_train_res.sum()}")
    
    # Initialize base estimators
    rf = RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)
    xgb = XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, eval_metric='logloss')
    lgb = LGBMClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, verbosity=-1)
    
    # Train base models to compare
    models = {
        "Random Forest": rf,
        "XGBoost": xgb,
        "LightGBM": lgb
    }
    
    results = []
    
    for name, clf in models.items():
        print(f"Training base model: {name}...")
        clf.fit(X_train_res, y_train_res)
        y_pred = clf.predict(X_test)
        y_prob = clf.predict_proba(X_test)[:, 1]
        
        acc = accuracy_score(y_test, y_pred)
        prec = precision_score(y_test, y_pred, zero_division=0)
        rec = recall_score(y_test, y_pred, zero_division=0)
        f1 = f1_score(y_test, y_pred, zero_division=0)
        auc = roc_auc_score(y_test, y_prob)
        auprc = average_precision_score(y_test, y_prob)
        
        results.append({
            "Model": name,
            "Accuracy": acc,
            "Precision": prec,
            "Recall": rec,
            "F1-Score": f1,
            "ROC-AUC": auc,
            "AUPRC": auprc
        })
        
    # Stacking Ensemble
    print("Training Stacking Ensemble Classifier...")
    base_estimators = [
        ('rf', RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ('xgb', XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, eval_metric='logloss')),
        ('lgb', LGBMClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, verbosity=-1))
    ]
    meta_clf = LogisticRegression(random_state=42)
    
    stacking_clf = StackingClassifier(
        estimators=base_estimators,
        final_estimator=meta_clf,
        cv=5,
        n_jobs=-1
    )
    
    stacking_clf.fit(X_train_res, y_train_res)
    
    y_pred_st = stacking_clf.predict(X_test)
    y_prob_st = stacking_clf.predict_proba(X_test)[:, 1]
    
    acc_st = accuracy_score(y_test, y_pred_st)
    prec_st = precision_score(y_test, y_pred_st, zero_division=0)
    rec_st = recall_score(y_test, y_pred_st, zero_division=0)
    f1_st = f1_score(y_test, y_pred_st, zero_division=0)
    auc_st = roc_auc_score(y_test, y_prob_st)
    auprc_st = average_precision_score(y_test, y_prob_st)
    
    results.append({
        "Model": "Stacking Ensemble",
        "Accuracy": acc_st,
        "Precision": prec_st,
        "Recall": rec_st,
        "F1-Score": f1_st,
        "ROC-AUC": auc_st,
        "AUPRC": auprc_st
    })
    
    # Display comparison table
    df_results = pd.DataFrame(results)
    print("\nModel Evaluation Summary on Unbalanced Test Set:")
    print(df_results.to_markdown(index=False))
    
    # Train the pipeline preprocessor and final model on the full resampled dataset
    print("\nTraining final Stacking Ensemble on full resampled dataset...")
    X_full_res, y_full_res = smote.fit_resample(X, y)
    
    final_stacking_clf = StackingClassifier(
        estimators=[
            ('rf', RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
            ('xgb', XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, eval_metric='logloss')),
            ('lgb', LGBMClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42, n_jobs=-1, verbosity=-1))
        ],
        final_estimator=LogisticRegression(random_state=42),
        cv=5,
        n_jobs=-1
    )
    final_stacking_clf.fit(X_full_res, y_full_res)
    
    # Fit the preprocessing pipeline on raw features and save it
    pipeline = BankPreprocessPipeline()
    pipeline.fit(X)
    
    # Paths to save
    base_dir = os.path.join(os.path.dirname(__file__), "..")
    model_path = os.path.join(base_dir, "bank_statement_fraud_model.pkl")
    prep_path = os.path.join(base_dir, "bank_statement_preprocessor.pkl")
    
    joblib.dump(final_stacking_clf, model_path)
    joblib.dump(pipeline, prep_path)
    
    print(f"\nSaved final model to: {model_path}")
    print(f"Saved preprocessor pipeline state to: {prep_path}")
    
    # Write a markdown file with performance report for Phase 9
    report_path = os.path.join(os.path.dirname(__file__), "model_report.md")
    with open(report_path, "w") as f:
        f.write("# Model Training Report\n\n")
        f.write(df_results.to_markdown(index=False))
        f.write("\n\n*The ensemble model utilizes RandomForest, XGBoost, and LightGBM base models with a LogisticRegression meta-classifier, trained on SMOTE-resampled bank transactions.*")
    print(f"Saved evaluation report to: {report_path}")

if __name__ == "__main__":
    train_and_evaluate()
