from infra.rabbitmq import rmq


def rabbitmq_consume() -> None:
    rmqChannel=rmq._get_or_create_channel("agent_requests")

    rmqChannel.basic_consume(
        queue="agent_requests",
        on_message_callback=lambda ch, method, properties, body: print(body),
    )
    