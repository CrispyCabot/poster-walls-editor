import { CfnOutput, Duration, Tags } from 'aws-cdk-lib';
import type * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';

export interface AlarmsConstructProps {
  readonly fn: lambda.IFunction;
  readonly httpApi: apigwv2.HttpApi;
}

export class AlarmsConstruct extends Construct {
  readonly topic: sns.Topic;

  constructor(scope: Construct, id: string, props: AlarmsConstructProps) {
    super(scope, id);
    Tags.of(this).add('component', 'monitoring');

    this.topic = new sns.Topic(this, 'Topic', { topicName: 'poster-walls-editor-alerts' });
    const notify = new actions.SnsAction(this.topic);
    const fiveMinutes = Duration.minutes(5);

    const alarms = [
      new cloudwatch.Alarm(this, 'ApiErrors', {
        alarmName: 'poster-walls-editor-api-errors',
        alarmDescription: 'The API Lambda is throwing errors.',
        metric: props.fn.metricErrors({ period: fiveMinutes, statistic: 'Sum' }),
        threshold: 5,
        evaluationPeriods: 1,
      }),
      new cloudwatch.Alarm(this, 'ApiServerErrors', {
        alarmName: 'poster-walls-editor-api-5xx',
        alarmDescription: 'The API is returning 5xx responses.',
        metric: props.httpApi.metricServerError({ period: fiveMinutes, statistic: 'Sum' }),
        threshold: 10,
        evaluationPeriods: 1,
      }),
      new cloudwatch.Alarm(this, 'ApiTrafficSpike', {
        alarmName: 'poster-walls-editor-api-traffic-spike',
        alarmDescription: 'Unusually many API calls in an hour, which drives Lambda and DynamoDB cost.',
        metric: props.fn.metricInvocations({ period: Duration.hours(1), statistic: 'Sum' }),
        threshold: 20_000,
        evaluationPeriods: 1,
      }),
    ];
    for (const alarm of alarms) alarm.addAlarmAction(notify);

    new CfnOutput(this, 'AlertsTopicArn', {
      value: this.topic.topicArn,
      description: 'Subscribe an email to this topic to receive the alarms',
    });
  }
}
